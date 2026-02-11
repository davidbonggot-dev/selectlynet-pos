from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, UploadFile, File, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
from passlib.context import CryptContext
import jwt
import asyncio
import resend
import base64
from io import BytesIO
from PIL import Image
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Security
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# JWT Configuration
JWT_SECRET = os.environ.get('JWT_SECRET', 'selectlynet_secret_key_2026')
JWT_ALGORITHM = os.environ.get('JWT_ALGORITHM', 'HS256')
JWT_EXPIRATION_HOURS = int(os.environ.get('JWT_EXPIRATION_HOURS', '24'))

# Resend Configuration
resend.api_key = os.environ.get('RESEND_API_KEY')
SENDER_EMAIL = os.environ.get('SENDER_EMAIL', 'onboarding@resend.dev')

# OpenAI Configuration
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')

app = FastAPI()
api_router = APIRouter(prefix="/api")

logger = logging.getLogger(__name__)

# ============= MODELS =============

class UserRegister(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    role: str = "seller"

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str
    email: str
    full_name: str
    role: str
    is_active: bool = True
    created_at: str

class StoreCreate(BaseModel):
    name: str
    address: str
    contact_number: str
    logo_url: Optional[str] = None

class Store(BaseModel):
    model_config = ConfigDict(extra="ignore")
    store_id: str
    seller_id: str
    name: str
    address: str
    contact_number: str
    logo_url: Optional[str] = None
    created_at: str

class ProductCreate(BaseModel):
    name: str
    sku: str
    barcode: str
    category: str
    price: float
    cost: float
    stock_quantity: int
    image_url: Optional[str] = None

class Product(BaseModel):
    model_config = ConfigDict(extra="ignore")
    product_id: str
    store_id: str
    name: str
    sku: str
    barcode: str
    category: str
    price: float
    cost: float
    stock_quantity: int
    image_url: Optional[str] = None
    image_hash: Optional[str] = None
    created_at: str

class SaleItemCreate(BaseModel):
    product_id: str
    quantity: int
    price_at_sale: float

class SaleCreate(BaseModel):
    store_id: str
    items: List[SaleItemCreate]
    payment_method: str = "cash"

class Sale(BaseModel):
    model_config = ConfigDict(extra="ignore")
    sale_id: str
    store_id: str
    seller_id: str
    total_amount: float
    payment_method: str
    created_at: str

class SaleItem(BaseModel):
    model_config = ConfigDict(extra="ignore")
    sale_item_id: str
    sale_id: str
    product_id: str
    product_name: str
    quantity: int
    price_at_sale: float
    subtotal: float

# ============= UTILITIES =============

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return encoded_jwt

def decode_access_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    token = credentials.credentials
    payload = decode_access_token(token)
    user_id = payload.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    
    if not user.get("is_active", True):
        raise HTTPException(status_code=403, detail="Account is deactivated")
    
    return user

async def require_role(role: str):
    async def role_checker(current_user: dict = Depends(get_current_user)) -> dict:
        if current_user["role"] != role:
            raise HTTPException(status_code=403, detail=f"Access denied. {role} role required")
        return current_user
    return role_checker

async def send_email(to_email: str, subject: str, html_content: str):
    try:
        params = {
            "from": SENDER_EMAIL,
            "to": [to_email],
            "subject": subject,
            "html": html_content
        }
        email_response = await asyncio.to_thread(resend.Emails.send, params)
        logger.info(f"Email sent to {to_email}: {email_response.get('id')}")
        return email_response
    except Exception as e:
        logger.error(f"Failed to send email to {to_email}: {str(e)}")

async def analyze_image_similarity(image_base64: str, store_id: str) -> Optional[Dict]:
    try:
        existing_products = await db.products.find(
            {"store_id": store_id, "image_url": {"$exists": True, "$ne": None}},
            {"_id": 0}
        ).to_list(100)
        
        if not existing_products:
            return None
        
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"image_check_{uuid.uuid4()}",
            system_message="You are an expert at analyzing product images. Compare the uploaded image with existing product images and determine if they are similar or duplicates."
        ).with_model("openai", "gpt-5.2")
        
        product_descriptions = "\n".join([
            f"- Product ID: {p['product_id']}, Name: {p['name']}, SKU: {p['sku']}"
            for p in existing_products[:5]
        ])
        
        image_content = ImageContent(image_base64=image_base64)
        message = UserMessage(
            text=f"Analyze this product image. Here are existing products in the store:\n{product_descriptions}\n\nIs this image similar to any existing product? Reply with JSON only: {{\"is_duplicate\": true/false, \"similar_product_id\": \"id or null\", \"confidence\": 0-100, \"reason\": \"explanation\"}}",
            file_contents=[image_content]
        )
        
        response = await chat.send_message(message)
        
        import json
        try:
            result = json.loads(response)
            if result.get("is_duplicate") and result.get("confidence", 0) > 70:
                similar_product = next(
                    (p for p in existing_products if p["product_id"] == result.get("similar_product_id")),
                    None
                )
                return similar_product
        except:
            pass
        
        return None
    except Exception as e:
        logger.error(f"Image similarity check failed: {str(e)}")
        return None

# ============= AUTH ROUTES =============

@api_router.post("/auth/register")
async def register(user_data: UserRegister):
    existing_user = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = str(uuid.uuid4())
    hashed_password = hash_password(user_data.password)
    
    new_user = {
        "user_id": user_id,
        "email": user_data.email,
        "password_hash": hashed_password,
        "full_name": user_data.full_name,
        "role": user_data.role,
        "is_active": True,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.users.insert_one(new_user)
    
    # Send welcome email
    html_content = f"""
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #4F46E5;">Welcome to SelectlyNet POS!</h2>
        <p>Hi {user_data.full_name},</p>
        <p>Your account has been successfully created. You can now log in and start managing your stores.</p>
        <p><strong>Role:</strong> {user_data.role.capitalize()}</p>
        <p>Best regards,<br>SelectlyNet Team</p>
    </div>
    """
    asyncio.create_task(send_email(user_data.email, "Welcome to SelectlyNet POS", html_content))
    
    token = create_access_token({"user_id": user_id, "email": user_data.email, "role": user_data.role})
    
    return {
        "message": "Registration successful",
        "token": token,
        "user": User(**{k: v for k, v in new_user.items() if k != "password_hash"})
    }

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    if not user.get("is_active", True):
        raise HTTPException(status_code=403, detail="Account is deactivated")
    
    token = create_access_token({
        "user_id": user["user_id"],
        "email": user["email"],
        "role": user["role"]
    })
    
    return {
        "message": "Login successful",
        "token": token,
        "user": User(**{k: v for k, v in user.items() if k != "password_hash"})
    }

@api_router.get("/auth/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return User(**current_user)

# ============= STORE ROUTES =============

@api_router.get("/stores")
async def get_stores(current_user: dict = Depends(get_current_user)):
    if current_user["role"] == "seller":
        stores = await db.stores.find({"seller_id": current_user["user_id"]}, {"_id": 0}).to_list(1000)
    else:
        stores = await db.stores.find({}, {"_id": 0}).to_list(1000)
    return stores

@api_router.post("/stores")
async def create_store(store_data: StoreCreate, current_user: dict = Depends(require_role("seller"))):
    store_id = str(uuid.uuid4())
    new_store = {
        "store_id": store_id,
        "seller_id": current_user["user_id"],
        "name": store_data.name,
        "address": store_data.address,
        "contact_number": store_data.contact_number,
        "logo_url": store_data.logo_url,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.stores.insert_one(new_store)
    return Store(**new_store)

@api_router.get("/stores/{store_id}")
async def get_store(store_id: str, current_user: dict = Depends(get_current_user)):
    store = await db.stores.find_one({"store_id": store_id}, {"_id": 0})
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    
    if current_user["role"] == "seller" and store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    return Store(**store)

@api_router.put("/stores/{store_id}")
async def update_store(store_id: str, store_data: StoreCreate, current_user: dict = Depends(require_role("seller"))):
    store = await db.stores.find_one({"store_id": store_id}, {"_id": 0})
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    
    if store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    update_data = store_data.model_dump()
    await db.stores.update_one({"store_id": store_id}, {"$set": update_data})
    
    updated_store = await db.stores.find_one({"store_id": store_id}, {"_id": 0})
    return Store(**updated_store)

@api_router.delete("/stores/{store_id}")
async def delete_store(store_id: str, current_user: dict = Depends(require_role("seller"))):
    store = await db.stores.find_one({"store_id": store_id}, {"_id": 0})
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    
    if store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    await db.stores.delete_one({"store_id": store_id})
    await db.products.delete_many({"store_id": store_id})
    await db.sales.delete_many({"store_id": store_id})
    
    return {"message": "Store deleted successfully"}

# ============= PRODUCT ROUTES =============

@api_router.get("/stores/{store_id}/products")
async def get_products(store_id: str, current_user: dict = Depends(get_current_user)):
    store = await db.stores.find_one({"store_id": store_id}, {"_id": 0})
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    
    if current_user["role"] == "seller" and store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    products = await db.products.find({"store_id": store_id}, {"_id": 0}).to_list(1000)
    return products

@api_router.post("/products/check-duplicate")
async def check_duplicate_product(store_id: str = Form(...), image: UploadFile = File(...), current_user: dict = Depends(get_current_user)):
    try:
        image_data = await image.read()
        image_base64 = base64.b64encode(image_data).decode('utf-8')
        
        similar_product = await analyze_image_similarity(image_base64, store_id)
        
        if similar_product:
            return {
                "is_duplicate": True,
                "similar_product": Product(**similar_product),
                "message": "Similar product found. Consider editing existing product instead."
            }
        else:
            return {
                "is_duplicate": False,
                "message": "No similar product found. You can proceed with adding this product."
            }
    except Exception as e:
        logger.error(f"Duplicate check failed: {str(e)}")
        return {
            "is_duplicate": False,
            "message": "Duplicate check unavailable. You can proceed with adding this product."
        }

@api_router.post("/stores/{store_id}/products")
async def create_product(store_id: str, product_data: ProductCreate, current_user: dict = Depends(require_role("seller"))):
    store = await db.stores.find_one({"store_id": store_id}, {"_id": 0})
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    
    if store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    product_id = str(uuid.uuid4())
    new_product = {
        "product_id": product_id,
        "store_id": store_id,
        "name": product_data.name,
        "sku": product_data.sku,
        "barcode": product_data.barcode,
        "category": product_data.category,
        "price": product_data.price,
        "cost": product_data.cost,
        "stock_quantity": product_data.stock_quantity,
        "image_url": product_data.image_url,
        "image_hash": None,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.products.insert_one(new_product)
    return Product(**new_product)

@api_router.get("/products/{product_id}")
async def get_product(product_id: str, current_user: dict = Depends(get_current_user)):
    product = await db.products.find_one({"product_id": product_id}, {"_id": 0})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    store = await db.stores.find_one({"store_id": product["store_id"]}, {"_id": 0})
    if current_user["role"] == "seller" and store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    return Product(**product)

@api_router.put("/products/{product_id}")
async def update_product(product_id: str, product_data: ProductCreate, current_user: dict = Depends(require_role("seller"))):
    product = await db.products.find_one({"product_id": product_id}, {"_id": 0})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    store = await db.stores.find_one({"store_id": product["store_id"]}, {"_id": 0})
    if store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    update_data = product_data.model_dump()
    await db.products.update_one({"product_id": product_id}, {"$set": update_data})
    
    updated_product = await db.products.find_one({"product_id": product_id}, {"_id": 0})
    return Product(**updated_product)

@api_router.delete("/products/{product_id}")
async def delete_product(product_id: str, current_user: dict = Depends(require_role("seller"))):
    product = await db.products.find_one({"product_id": product_id}, {"_id": 0})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    store = await db.stores.find_one({"store_id": product["store_id"]}, {"_id": 0})
    if store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    await db.products.delete_one({"product_id": product_id})
    return {"message": "Product deleted successfully"}

# ============= SALES ROUTES =============

@api_router.post("/sales")
async def create_sale(sale_data: SaleCreate, current_user: dict = Depends(require_role("seller"))):
    store = await db.stores.find_one({"store_id": sale_data.store_id}, {"_id": 0})
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    
    if store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    sale_id = str(uuid.uuid4())
    total_amount = 0
    sale_items = []
    
    for item in sale_data.items:
        product = await db.products.find_one({"product_id": item.product_id}, {"_id": 0})
        if not product:
            raise HTTPException(status_code=404, detail=f"Product {item.product_id} not found")
        
        if product["stock_quantity"] < item.quantity:
            raise HTTPException(status_code=400, detail=f"Insufficient stock for {product['name']}")
        
        subtotal = item.price_at_sale * item.quantity
        total_amount += subtotal
        
        sale_item = {
            "sale_item_id": str(uuid.uuid4()),
            "sale_id": sale_id,
            "product_id": item.product_id,
            "product_name": product["name"],
            "quantity": item.quantity,
            "price_at_sale": item.price_at_sale,
            "subtotal": subtotal
        }
        sale_items.append(sale_item)
        
        await db.products.update_one(
            {"product_id": item.product_id},
            {"$inc": {"stock_quantity": -item.quantity}}
        )
    
    new_sale = {
        "sale_id": sale_id,
        "store_id": sale_data.store_id,
        "seller_id": current_user["user_id"],
        "total_amount": total_amount,
        "payment_method": sale_data.payment_method,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.sales.insert_one(new_sale)
    await db.sale_items.insert_many(sale_items)
    
    return {
        "sale": Sale(**new_sale),
        "items": [SaleItem(**item) for item in sale_items]
    }

@api_router.get("/stores/{store_id}/sales")
async def get_sales(store_id: str, current_user: dict = Depends(get_current_user)):
    store = await db.stores.find_one({"store_id": store_id}, {"_id": 0})
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    
    if current_user["role"] == "seller" and store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    sales = await db.sales.find({"store_id": store_id}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    
    sales_with_items = []
    for sale in sales:
        items = await db.sale_items.find({"sale_id": sale["sale_id"]}, {"_id": 0}).to_list(100)
        sales_with_items.append({
            "sale": sale,
            "items": items
        })
    
    return sales_with_items

@api_router.get("/stores/{store_id}/reports")
async def get_reports(store_id: str, current_user: dict = Depends(get_current_user)):
    store = await db.stores.find_one({"store_id": store_id}, {"_id": 0})
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    
    if current_user["role"] == "seller" and store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=now.weekday())
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    
    daily_sales = await db.sales.aggregate([
        {"$match": {"store_id": store_id, "created_at": {"$gte": today_start.isoformat()}}},
        {"$group": {"_id": None, "total": {"$sum": "$total_amount"}, "count": {"$sum": 1}}}
    ]).to_list(1)
    
    weekly_sales = await db.sales.aggregate([
        {"$match": {"store_id": store_id, "created_at": {"$gte": week_start.isoformat()}}},
        {"$group": {"_id": None, "total": {"$sum": "$total_amount"}, "count": {"$sum": 1}}}
    ]).to_list(1)
    
    monthly_sales = await db.sales.aggregate([
        {"$match": {"store_id": store_id, "created_at": {"$gte": month_start.isoformat()}}},
        {"$group": {"_id": None, "total": {"$sum": "$total_amount"}, "count": {"$sum": 1}}}
    ]).to_list(1)
    
    best_selling = await db.sale_items.aggregate([
        {"$lookup": {"from": "sales", "localField": "sale_id", "foreignField": "sale_id", "as": "sale"}},
        {"$unwind": "$sale"},
        {"$match": {"sale.store_id": store_id}},
        {"$group": {"_id": "$product_id", "product_name": {"$first": "$product_name"}, "total_quantity": {"$sum": "$quantity"}, "total_revenue": {"$sum": "$subtotal"}}},
        {"$sort": {"total_quantity": -1}},
        {"$limit": 10}
    ]).to_list(10)
    
    low_stock = await db.products.find(
        {"store_id": store_id, "stock_quantity": {"$lt": 10}},
        {"_id": 0}
    ).sort("stock_quantity", 1).to_list(10)
    
    return {
        "daily": daily_sales[0] if daily_sales else {"total": 0, "count": 0},
        "weekly": weekly_sales[0] if weekly_sales else {"total": 0, "count": 0},
        "monthly": monthly_sales[0] if monthly_sales else {"total": 0, "count": 0},
        "best_selling": best_selling,
        "low_stock": low_stock
    }

# ============= ADMIN ROUTES =============

@api_router.get("/admin/sellers")
async def get_sellers(current_user: dict = Depends(require_role("admin"))):
    sellers = await db.users.find({"role": "seller"}, {"_id": 0, "password_hash": 0}).to_list(1000)
    
    sellers_with_stores = []
    for seller in sellers:
        stores = await db.stores.find({"seller_id": seller["user_id"]}, {"_id": 0}).to_list(1000)
        total_sales = await db.sales.aggregate([
            {"$match": {"seller_id": seller["user_id"]}},
            {"$group": {"_id": None, "total": {"$sum": "$total_amount"}}}
        ]).to_list(1)
        
        sellers_with_stores.append({
            **seller,
            "stores_count": len(stores),
            "total_sales": total_sales[0]["total"] if total_sales else 0
        })
    
    return sellers_with_stores

@api_router.put("/admin/sellers/{seller_id}/toggle-active")
async def toggle_seller_active(seller_id: str, current_user: dict = Depends(require_role("admin"))):
    seller = await db.users.find_one({"user_id": seller_id, "role": "seller"}, {"_id": 0})
    if not seller:
        raise HTTPException(status_code=404, detail="Seller not found")
    
    new_status = not seller.get("is_active", True)
    await db.users.update_one({"user_id": seller_id}, {"$set": {"is_active": new_status}})
    
    status_text = "activated" if new_status else "deactivated"
    html_content = f"""
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #4F46E5;">Account Status Update</h2>
        <p>Hi {seller['full_name']},</p>
        <p>Your account has been <strong>{status_text}</strong> by an administrator.</p>
        <p>If you have any questions, please contact support.</p>
        <p>Best regards,<br>SelectlyNet Team</p>
    </div>
    """
    asyncio.create_task(send_email(seller["email"], f"Account {status_text.capitalize()}", html_content))
    
    return {"message": f"Seller {status_text} successfully", "is_active": new_status}

@api_router.delete("/admin/sellers/{seller_id}")
async def delete_seller(seller_id: str, current_user: dict = Depends(require_role("admin"))):
    seller = await db.users.find_one({"user_id": seller_id, "role": "seller"}, {"_id": 0})
    if not seller:
        raise HTTPException(status_code=404, detail="Seller not found")
    
    await db.users.delete_one({"user_id": seller_id})
    stores = await db.stores.find({"seller_id": seller_id}, {"_id": 0}).to_list(1000)
    
    for store in stores:
        await db.products.delete_many({"store_id": store["store_id"]})
        await db.sales.delete_many({"store_id": store["store_id"]})
    
    await db.stores.delete_many({"seller_id": seller_id})
    
    return {"message": "Seller and all associated data deleted successfully"}

@api_router.get("/admin/dashboard")
async def get_admin_dashboard(current_user: dict = Depends(require_role("admin"))):
    total_users = await db.users.count_documents({"role": "seller"})
    active_sellers = await db.users.count_documents({"role": "seller", "is_active": True})
    total_stores = await db.stores.count_documents({})
    
    total_revenue = await db.sales.aggregate([
        {"$group": {"_id": None, "total": {"$sum": "$total_amount"}}}
    ]).to_list(1)
    
    recent_sales = await db.sales.find({}, {"_id": 0}).sort("created_at", -1).limit(10).to_list(10)
    
    sales_by_day = await db.sales.aggregate([
        {
            "$addFields": {
                "date": {"$substr": ["$created_at", 0, 10]}
            }
        },
        {
            "$group": {
                "_id": "$date",
                "total": {"$sum": "$total_amount"},
                "count": {"$sum": 1}
            }
        },
        {"$sort": {"_id": -1}},
        {"$limit": 30}
    ]).to_list(30)
    
    return {
        "total_sellers": total_users,
        "active_sellers": active_sellers,
        "total_stores": total_stores,
        "total_revenue": total_revenue[0]["total"] if total_revenue else 0,
        "recent_sales": recent_sales,
        "sales_by_day": sales_by_day
    }

# ============= SEARCH ROUTES =============

@api_router.get("/stores/{store_id}/products/search")
async def search_products(store_id: str, q: str = "", current_user: dict = Depends(get_current_user)):
    store = await db.stores.find_one({"store_id": store_id}, {"_id": 0})
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    
    if current_user["role"] == "seller" and store["seller_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    query = {"store_id": store_id}
    if q:
        query["$or"] = [
            {"name": {"$regex": q, "$options": "i"}},
            {"barcode": {"$regex": q, "$options": "i"}},
            {"sku": {"$regex": q, "$options": "i"}}
        ]
    
    products = await db.products.find(query, {"_id": 0}).to_list(100)
    return products

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()