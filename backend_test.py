import requests
import json
import sys
from datetime import datetime
import time

class SelectlyNetAPITester:
    def __init__(self, base_url="https://selectly-retail.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.seller_token = None
        self.admin_token = None
        self.test_store_id = None
        self.test_product_id = None
        self.tests_run = 0
        self.tests_passed = 0
        
    def log_test(self, name, success, message=""):
        """Log test results"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name}: PASSED {message}")
        else:
            print(f"❌ {name}: FAILED {message}")
        
    def make_request(self, method, endpoint, data=None, token=None, files=None):
        """Make API request with error handling"""
        url = f"{self.api_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        
        if token:
            headers['Authorization'] = f'Bearer {token}'
            
        if files:
            headers.pop('Content-Type', None)  # Remove content-type for file uploads
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers)
            elif method == 'POST':
                if files:
                    response = requests.post(url, files=files, data=data, headers=headers)
                else:
                    response = requests.post(url, json=data, headers=headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)
            else:
                raise ValueError(f"Unsupported method: {method}")
                
            return response
        except Exception as e:
            print(f"Request failed: {str(e)}")
            return None

    def test_auth_register_seller(self):
        """Test seller registration"""
        test_email = f"testseller_{int(time.time())}@example.com"
        data = {
            "email": test_email,
            "password": "testpass123",
            "full_name": "Test Seller",
            "role": "seller"
        }
        
        response = self.make_request('POST', 'auth/register', data)
        if response and response.status_code == 200:
            result = response.json()
            self.seller_token = result.get('token')
            self.log_test("Seller Registration", True, f"- Token received, user ID: {result.get('user', {}).get('user_id')}")
            return True
        else:
            error_msg = response.json().get('detail', 'Unknown error') if response else 'Request failed'
            self.log_test("Seller Registration", False, f"- {error_msg}")
            return False

    def test_auth_register_admin(self):
        """Test admin registration"""
        test_email = f"testadmin_{int(time.time())}@example.com"
        data = {
            "email": test_email,
            "password": "adminpass123",
            "full_name": "Test Admin",
            "role": "admin"
        }
        
        response = self.make_request('POST', 'auth/register', data)
        if response and response.status_code == 200:
            result = response.json()
            self.admin_token = result.get('token')
            self.log_test("Admin Registration", True, f"- Token received, user ID: {result.get('user', {}).get('user_id')}")
            return True
        else:
            error_msg = response.json().get('detail', 'Unknown error') if response else 'Request failed'
            self.log_test("Admin Registration", False, f"- {error_msg}")
            return False

    def test_auth_login_seller(self):
        """Test seller login with demo credentials"""
        data = {
            "email": "seller@demo.com",
            "password": "seller123"
        }
        
        response = self.make_request('POST', 'auth/login', data)
        if response and response.status_code == 200:
            result = response.json()
            self.seller_token = result.get('token')
            self.log_test("Seller Login", True, f"- Demo seller login successful")
            return True
        else:
            self.log_test("Seller Login", False, f"- Demo credentials may not exist")
            return False

    def test_auth_me(self):
        """Test get current user info"""
        if not self.seller_token:
            self.log_test("Auth Me", False, "- No seller token available")
            return False
            
        response = self.make_request('GET', 'auth/me', token=self.seller_token)
        if response and response.status_code == 200:
            user_info = response.json()
            self.log_test("Get User Info", True, f"- User: {user_info.get('full_name')}")
            return True
        else:
            self.log_test("Get User Info", False, f"- Token validation failed")
            return False

    def test_store_create(self):
        """Test store creation"""
        if not self.seller_token:
            self.log_test("Store Creation", False, "- No seller token available")
            return False
            
        data = {
            "name": f"Test Store {int(time.time())}",
            "address": "123 Test Street, Test City",
            "contact_number": "+1-555-0123",
            "logo_url": "https://placehold.co/100x100/4F46E5/FFFFFF?text=Store"
        }
        
        response = self.make_request('POST', 'stores', data, token=self.seller_token)
        if response and response.status_code == 200:
            store_data = response.json()
            self.test_store_id = store_data.get('store_id')
            self.log_test("Store Creation", True, f"- Store ID: {self.test_store_id}")
            return True
        else:
            error_msg = response.json().get('detail', 'Unknown error') if response else 'Request failed'
            self.log_test("Store Creation", False, f"- {error_msg}")
            return False

    def test_store_list(self):
        """Test getting stores list"""
        if not self.seller_token:
            self.log_test("Store List", False, "- No seller token available")
            return False
            
        response = self.make_request('GET', 'stores', token=self.seller_token)
        if response and response.status_code == 200:
            stores = response.json()
            self.log_test("Store List", True, f"- Found {len(stores)} store(s)")
            return True
        else:
            self.log_test("Store List", False, f"- Failed to fetch stores")
            return False

    def test_product_create(self):
        """Test product creation"""
        if not self.seller_token or not self.test_store_id:
            self.log_test("Product Creation", False, "- Missing token or store ID")
            return False
            
        data = {
            "name": f"Test Product {int(time.time())}",
            "sku": f"TST{int(time.time())}",
            "barcode": f"123456789{int(time.time()) % 1000}",
            "category": "Test Category",
            "price": 19.99,
            "cost": 10.00,
            "stock_quantity": 50,
            "image_url": "https://images.unsplash.com/photo-1682764330940-5802113eaaa4?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA3MDB8MHwxfHNlYXJjaHwyfHxtaW5pbWFsaXN0JTIwcmV0YWlsJTIwcHJvZHVjdCUyMHBob3RvZ3JhcGh5JTIwd2hpdGUlMjBiYWNrZ3JvdW5kfGVufDB8fHx8MTc3MDc4NjQwOXww&ixlib=rb-4.1.0&q=85"
        }
        
        response = self.make_request('POST', f'stores/{self.test_store_id}/products', data, token=self.seller_token)
        if response and response.status_code == 200:
            product_data = response.json()
            self.test_product_id = product_data.get('product_id')
            self.log_test("Product Creation", True, f"- Product ID: {self.test_product_id}")
            return True
        else:
            error_msg = response.json().get('detail', 'Unknown error') if response else 'Request failed'
            self.log_test("Product Creation", False, f"- {error_msg}")
            return False

    def test_product_search(self):
        """Test product search functionality"""
        if not self.seller_token or not self.test_store_id:
            self.log_test("Product Search", False, "- Missing token or store ID")
            return False
            
        # Test search with query
        response = self.make_request('GET', f'stores/{self.test_store_id}/products/search?q=Test', token=self.seller_token)
        if response and response.status_code == 200:
            products = response.json()
            self.log_test("Product Search", True, f"- Found {len(products)} product(s) matching 'Test'")
            return True
        else:
            self.log_test("Product Search", False, f"- Search failed")
            return False

    def test_sale_create(self):
        """Test sale creation (POS functionality)"""
        if not self.seller_token or not self.test_store_id or not self.test_product_id:
            self.log_test("Sale Creation", False, "- Missing token, store ID, or product ID")
            return False
            
        data = {
            "store_id": self.test_store_id,
            "items": [
                {
                    "product_id": self.test_product_id,
                    "quantity": 2,
                    "price_at_sale": 19.99
                }
            ],
            "payment_method": "cash"
        }
        
        response = self.make_request('POST', 'sales', data, token=self.seller_token)
        if response and response.status_code == 200:
            sale_data = response.json()
            sale_id = sale_data.get('sale', {}).get('sale_id')
            total_amount = sale_data.get('sale', {}).get('total_amount')
            self.log_test("Sale Creation", True, f"- Sale ID: {sale_id}, Total: ${total_amount}")
            return True
        else:
            error_msg = response.json().get('detail', 'Unknown error') if response else 'Request failed'
            self.log_test("Sale Creation", False, f"- {error_msg}")
            return False

    def test_reports(self):
        """Test reports functionality"""
        if not self.seller_token or not self.test_store_id:
            self.log_test("Reports", False, "- Missing token or store ID")
            return False
            
        response = self.make_request('GET', f'stores/{self.test_store_id}/reports', token=self.seller_token)
        if response and response.status_code == 200:
            reports = response.json()
            daily_total = reports.get('daily', {}).get('total', 0)
            weekly_total = reports.get('weekly', {}).get('total', 0) 
            self.log_test("Reports", True, f"- Daily: ${daily_total}, Weekly: ${weekly_total}")
            return True
        else:
            self.log_test("Reports", False, f"- Reports fetch failed")
            return False

    def test_admin_dashboard(self):
        """Test admin dashboard"""
        if not self.admin_token:
            self.log_test("Admin Dashboard", False, "- No admin token available")
            return False
            
        response = self.make_request('GET', 'admin/dashboard', token=self.admin_token)
        if response and response.status_code == 200:
            dashboard_data = response.json()
            total_sellers = dashboard_data.get('total_sellers', 0)
            total_revenue = dashboard_data.get('total_revenue', 0)
            self.log_test("Admin Dashboard", True, f"- {total_sellers} sellers, ${total_revenue} revenue")
            return True
        else:
            self.log_test("Admin Dashboard", False, f"- Dashboard fetch failed")
            return False

    def test_admin_sellers(self):
        """Test admin sellers management"""
        if not self.admin_token:
            self.log_test("Admin Sellers", False, "- No admin token available")
            return False
            
        response = self.make_request('GET', 'admin/sellers', token=self.admin_token)
        if response and response.status_code == 200:
            sellers = response.json()
            self.log_test("Admin Sellers", True, f"- Found {len(sellers)} seller(s)")
            return True
        else:
            self.log_test("Admin Sellers", False, f"- Sellers fetch failed")
            return False

    def run_all_tests(self):
        """Run comprehensive test suite"""
        print("\n🚀 Starting SelectlyNet POS API Test Suite")
        print(f"🌐 Testing API endpoint: {self.api_url}")
        print("=" * 60)
        
        # Authentication Tests
        print("\n📋 AUTHENTICATION TESTS")
        self.test_auth_register_seller()
        self.test_auth_register_admin() 
        
        # Try demo login if registration fails
        if not self.seller_token:
            self.test_auth_login_seller()
            
        self.test_auth_me()
        
        # Store Management Tests
        print("\n🏪 STORE MANAGEMENT TESTS")
        self.test_store_create()
        self.test_store_list()
        
        # Product Management Tests
        print("\n📦 PRODUCT MANAGEMENT TESTS")
        self.test_product_create()
        self.test_product_search()
        
        # Sales/POS Tests
        print("\n💰 SALES & POS TESTS")
        self.test_sale_create()
        self.test_reports()
        
        # Admin Tests
        print("\n👨‍💼 ADMIN TESTS")
        self.test_admin_dashboard()
        self.test_admin_sellers()
        
        # Print final results
        print("\n" + "=" * 60)
        print(f"📊 FINAL RESULTS: {self.tests_passed}/{self.tests_run} tests passed")
        success_rate = (self.tests_passed / self.tests_run * 100) if self.tests_run > 0 else 0
        print(f"📈 Success Rate: {success_rate:.1f}%")
        
        if success_rate >= 80:
            print("🎉 API testing completed successfully!")
        elif success_rate >= 60:
            print("⚠️  API testing completed with some issues")
        else:
            print("❌ API testing found significant issues")
            
        return success_rate

def main():
    """Main test execution"""
    tester = SelectlyNetAPITester()
    success_rate = tester.run_all_tests()
    
    # Return appropriate exit code
    sys.exit(0 if success_rate >= 80 else 1)

if __name__ == "__main__":
    main()