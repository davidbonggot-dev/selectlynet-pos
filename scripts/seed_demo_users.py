#!/usr/bin/env python3
"""
Seed demo users for SelectlyNet POS
"""
import sys
import os
from pathlib import Path

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent.parent / 'backend'))

import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from datetime import datetime, timezone
import uuid
from dotenv import load_dotenv

# Load environment
load_dotenv(Path(__file__).parent.parent / 'backend' / '.env')

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

async def seed_demo_users():
    # Connect to MongoDB
    mongo_url = os.environ['MONGO_URL']
    client = AsyncIOMotorClient(mongo_url)
    db = client[os.environ['DB_NAME']]
    
    # Demo users
    demo_users = [
        {
            "user_id": str(uuid.uuid4()),
            "email": "admin@demo.com",
            "password_hash": pwd_context.hash("admin123"),
            "full_name": "Demo Admin",
            "role": "admin",
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat()
        },
        {
            "user_id": str(uuid.uuid4()),
            "email": "seller@demo.com",
            "password_hash": pwd_context.hash("seller123"),
            "full_name": "Demo Seller",
            "role": "seller",
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
    ]
    
    for user in demo_users:
        existing = await db.users.find_one({"email": user["email"]}, {"_id": 0})
        if existing:
            print(f"✓ User {user['email']} already exists")
        else:
            await db.users.insert_one(user)
            print(f"✓ Created user: {user['email']} (password: {user['email'].split('@')[0].split('.')[-1]}123)")
    
    client.close()
    print("\n✓ Demo users seeded successfully!")

if __name__ == "__main__":
    asyncio.run(seed_demo_users())
