import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import { API } from '../App';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { ArrowLeft, Search, Plus, Minus, Trash2, ShoppingCart, DollarSign } from 'lucide-react';

export default function POSInterface({ user, onLogout }) {
  const navigate = useNavigate();
  const { storeId } = useParams();
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    fetchProducts();
  }, [storeId]);

  const fetchProducts = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/stores/${storeId}/products/search?q=${searchQuery}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setProducts(response.data);
    } catch (error) {
      toast.error('Failed to fetch products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const debounce = setTimeout(() => {
      fetchProducts();
    }, 300);
    return () => clearTimeout(debounce);
  }, [searchQuery]);

  const addToCart = (product) => {
    const existingItem = cart.find(item => item.product_id === product.product_id);
    if (existingItem) {
      if (existingItem.quantity >= product.stock_quantity) {
        toast.error('Insufficient stock');
        return;
      }
      setCart(cart.map(item =>
        item.product_id === product.product_id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ));
    } else {
      setCart([...cart, { ...product, quantity: 1 }]);
    }
    toast.success(`${product.name} added to cart`);
  };

  const updateQuantity = (productId, newQuantity) => {
    const product = products.find(p => p.product_id === productId);
    if (newQuantity > product.stock_quantity) {
      toast.error('Insufficient stock');
      return;
    }
    if (newQuantity <= 0) {
      removeFromCart(productId);
    } else {
      setCart(cart.map(item =>
        item.product_id === productId ? { ...item, quantity: newQuantity } : item
      ));
    }
  };

  const removeFromCart = (productId) => {
    setCart(cart.filter(item => item.product_id !== productId));
  };

  const getTotal = () => {
    return cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error('Cart is empty');
      return;
    }

    setProcessing(true);
    try {
      const token = localStorage.getItem('token');
      const saleData = {
        store_id: storeId,
        items: cart.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity,
          price_at_sale: item.price
        })),
        payment_method: 'cash'
      };

      const response = await axios.post(`${API}/sales`, saleData, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.status === 200) {
        toast.success(`Sale completed! Total: $${getTotal().toFixed(2)}`);
        setCart([]);
        await fetchProducts();
      }
    } catch (error) {
      console.error('Checkout error:', error);
      if (error.response?.status === 401) {
        toast.error('Session expired. Please login again.');
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
      } else {
        toast.error(error.response?.data?.detail || 'Checkout failed. Please try again.');
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Button
            variant="ghost"
            onClick={() => navigate('/seller/dashboard')}
            data-testid="back-button"
            className="mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
          <h1 className="text-3xl font-bold text-gray-900">Point of Sale</h1>
        </div>
      </header>

      <div className="pos-split-screen">
        <div className="bg-gray-50 p-6 overflow-y-auto">
          <div className="mb-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
              <Input
                type="text"
                placeholder="Search or scan barcode..."
                data-testid="pos-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 h-12 text-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {products.map(product => (
              <button
                key={product.product_id}
                data-testid={`product-card-${product.product_id}`}
                onClick={() => addToCart(product)}
                disabled={product.stock_quantity === 0}
                className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-all duration-200 hover:-translate-y-1 disabled:opacity-50 disabled:cursor-not-allowed text-left"
              >
                <div className="aspect-square bg-gray-100 rounded-lg mb-3 overflow-hidden">
                  {product.image_url ? (
                    <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ShoppingCart className="w-8 h-8 text-gray-400" />
                    </div>
                  )}
                </div>
                <h3 className="font-semibold text-gray-900 mb-1 truncate">{product.name}</h3>
                <p className="text-sm text-gray-600 mb-2 truncate">{product.category}</p>
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold text-indigo-600 font-data">${product.price.toFixed(2)}</span>
                  <span className="text-xs text-gray-500 font-data">Stock: {product.stock_quantity}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border-l border-gray-200 flex flex-col shadow-xl">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center space-x-2 mb-2">
              <ShoppingCart className="w-6 h-6 text-indigo-600" />
              <h2 className="text-2xl font-bold text-gray-900">Cart</h2>
            </div>
            <p className="text-sm text-gray-600">{cart.length} items</p>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4" data-testid="cart-items">
            {cart.length === 0 ? (
              <div className="text-center py-12">
                <ShoppingCart className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500">Cart is empty</p>
              </div>
            ) : (
              cart.map(item => (
                <div
                  key={item.product_id}
                  data-testid={`cart-item-${item.product_id}`}
                  className="bg-gray-50 rounded-lg p-4 border border-gray-200"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900">{item.name}</h3>
                      <p className="text-sm text-gray-600 font-data">${item.price.toFixed(2)} each</p>
                    </div>
                    <button
                      onClick={() => removeFromCart(item.product_id)}
                      data-testid={`remove-item-${item.product_id}`}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => updateQuantity(item.product_id, item.quantity - 1)}
                        data-testid={`decrease-qty-${item.product_id}`}
                        className="w-8 h-8 rounded-lg border border-gray-300 flex items-center justify-center hover:bg-gray-100"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-12 text-center font-semibold font-data" data-testid={`qty-${item.product_id}`}>{item.quantity}</span>
                      <button
                        onClick={() => updateQuantity(item.product_id, item.quantity + 1)}
                        data-testid={`increase-qty-${item.product_id}`}
                        className="w-8 h-8 rounded-lg border border-gray-300 flex items-center justify-center hover:bg-gray-100"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    <span className="font-bold text-gray-900 font-data">${(item.price * item.quantity).toFixed(2)}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-gray-200 p-6 bg-gray-50">
            <div className="mb-4">
              <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
                <span>Subtotal</span>
                <span className="font-data">${getTotal().toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-xl font-bold text-gray-900">
                <span>Total</span>
                <span className="font-data" data-testid="cart-total">${getTotal().toFixed(2)}</span>
              </div>
            </div>
            <Button
              onClick={handleCheckout}
              disabled={cart.length === 0 || processing}
              data-testid="checkout-button"
              className="w-full h-12 bg-orange-600 hover:bg-orange-700 text-white font-bold text-lg rounded-lg transition-transform active:scale-95 uppercase tracking-wide"
            >
              {processing ? 'Processing...' : (
                <>
                  <DollarSign className="w-5 h-5 mr-2" />
                  Checkout
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}