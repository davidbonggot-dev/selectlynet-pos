import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import { API } from '../App';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ArrowLeft, Upload, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '../components/ui/alert';

export default function ProductForm({ user, onLogout, isEdit }) {
  const navigate = useNavigate();
  const { storeId, productId } = useParams();
  const [formData, setFormData] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: '',
    price: '',
    cost: '',
    stock_quantity: '',
    image_url: ''
  });
  const [loading, setLoading] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);

  useEffect(() => {
    if (isEdit && productId) {
      fetchProduct();
    }
  }, [isEdit, productId]);

  const fetchProduct = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/products/${productId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const product = response.data;
      setFormData({
        name: product.name,
        sku: product.sku,
        barcode: product.barcode,
        category: product.category,
        price: product.price.toString(),
        cost: product.cost.toString(),
        stock_quantity: product.stock_quantity.toString(),
        image_url: product.image_url || ''
      });
    } catch (error) {
      toast.error('Failed to fetch product details');
      navigate(`/seller/stores/${storeId}/products`);
    }
  };

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      
      if (!isEdit) {
        setCheckingDuplicate(true);
        try {
          const token = localStorage.getItem('token');
          const formData = new FormData();
          formData.append('store_id', storeId);
          formData.append('image', file);

          const response = await axios.post(`${API}/products/check-duplicate`, formData, {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'multipart/form-data'
            }
          });

          if (response.data.is_duplicate) {
            setDuplicateWarning(response.data.similar_product);
            toast.warning('Similar product found! Consider editing existing product.');
          } else {
            setDuplicateWarning(null);
          }
        } catch (error) {
          console.log('Duplicate check failed, continuing...');
        } finally {
          setCheckingDuplicate(false);
        }
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const token = localStorage.getItem('token');
      const productData = {
        ...formData,
        price: parseFloat(formData.price),
        cost: parseFloat(formData.cost),
        stock_quantity: parseInt(formData.stock_quantity)
      };

      if (isEdit) {
        await axios.put(`${API}/products/${productId}`, productData, {
          headers: { Authorization: `Bearer ${token}` }
        });
        toast.success('Product updated successfully');
      } else {
        await axios.post(`${API}/stores/${storeId}/products`, productData, {
          headers: { Authorization: `Bearer ${token}` }
        });
        toast.success('Product created successfully');
      }
      navigate(`/seller/stores/${storeId}/products`);
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Operation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Button
            variant="ghost"
            onClick={() => navigate(`/seller/stores/${storeId}/products`)}
            data-testid="back-button"
            className="mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Products
          </Button>
          <h1 className="text-3xl font-bold text-gray-900">
            {isEdit ? 'Edit Product' : 'Add New Product'}
          </h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {duplicateWarning && (
          <Alert className="mb-6 border-orange-200 bg-orange-50" data-testid="duplicate-warning">
            <AlertCircle className="h-4 w-4 text-orange-600" />
            <AlertDescription className="text-orange-800">
              Similar product found: <strong>{duplicateWarning.name}</strong> (SKU: {duplicateWarning.sku}).
              Consider editing that product instead.
              <Button
                variant="link"
                className="ml-2 text-orange-700 underline p-0 h-auto"
                onClick={() => navigate(`/seller/stores/${storeId}/products/${duplicateWarning.product_id}/edit`)}
              >
                Edit existing product
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <div className="bg-white rounded-xl border border-gray-200 p-8">
          <form onSubmit={handleSubmit} className="space-y-6" data-testid="product-form">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="name">Product Name *</Label>
                <Input
                  id="name"
                  data-testid="product-name-input"
                  placeholder="Premium Widget"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  className="h-11"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="category">Category *</Label>
                <Input
                  id="category"
                  data-testid="product-category-input"
                  placeholder="Electronics"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  required
                  className="h-11"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="sku">SKU *</Label>
                <Input
                  id="sku"
                  data-testid="product-sku-input"
                  placeholder="SKU-001"
                  value={formData.sku}
                  onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                  required
                  className="h-11 font-data"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="barcode">Barcode *</Label>
                <Input
                  id="barcode"
                  data-testid="product-barcode-input"
                  placeholder="123456789012"
                  value={formData.barcode}
                  onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                  required
                  className="h-11 font-data"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="price">Price ($) *</Label>
                <Input
                  id="price"
                  type="number"
                  step="0.01"
                  data-testid="product-price-input"
                  placeholder="99.99"
                  value={formData.price}
                  onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                  required
                  className="h-11 font-data"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="cost">Cost ($) *</Label>
                <Input
                  id="cost"
                  type="number"
                  step="0.01"
                  data-testid="product-cost-input"
                  placeholder="49.99"
                  value={formData.cost}
                  onChange={(e) => setFormData({ ...formData, cost: e.target.value })}
                  required
                  className="h-11 font-data"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="stock_quantity">Stock Quantity *</Label>
                <Input
                  id="stock_quantity"
                  type="number"
                  data-testid="product-stock-input"
                  placeholder="100"
                  value={formData.stock_quantity}
                  onChange={(e) => setFormData({ ...formData, stock_quantity: e.target.value })}
                  required
                  className="h-11 font-data"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="image_url">Image URL</Label>
                <Input
                  id="image_url"
                  data-testid="product-image-input"
                  placeholder="https://example.com/image.jpg"
                  value={formData.image_url}
                  onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                  className="h-11"
                />
              </div>
            </div>

            {!isEdit && (
              <div className="space-y-2">
                <Label htmlFor="image_file">Upload Image (AI Duplicate Detection)</Label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                  <input
                    id="image_file"
                    type="file"
                    accept="image/*"
                    data-testid="product-image-upload"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                  <label htmlFor="image_file" className="cursor-pointer">
                    <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-600">
                      {checkingDuplicate ? 'Checking for duplicates...' : 'Click to upload image'}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">AI will check for similar products</p>
                  </label>
                </div>
              </div>
            )}

            <div className="flex space-x-4 pt-4">
              <Button
                type="submit"
                data-testid="product-submit-button"
                disabled={loading || checkingDuplicate}
                className="flex-1 h-11 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition-transform active:scale-95"
              >
                {loading ? 'Saving...' : isEdit ? 'Update Product' : 'Create Product'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(`/seller/stores/${storeId}/products`)}
                className="flex-1 h-11"
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
