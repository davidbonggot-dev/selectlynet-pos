import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import { API } from '../App';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ArrowLeft, Store } from 'lucide-react';

export default function StoreForm({ user, onLogout, isEdit }) {
  const navigate = useNavigate();
  const { storeId } = useParams();
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    contact_number: '',
    logo_url: ''
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isEdit && storeId) {
      fetchStore();
    }
  }, [isEdit, storeId]);

  const fetchStore = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/stores/${storeId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setFormData({
        name: response.data.name,
        address: response.data.address,
        contact_number: response.data.contact_number,
        logo_url: response.data.logo_url || ''
      });
    } catch (error) {
      toast.error('Failed to fetch store details');
      navigate('/seller/dashboard');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const token = localStorage.getItem('token');
      if (isEdit) {
        await axios.put(`${API}/stores/${storeId}`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
        toast.success('Store updated successfully');
      } else {
        await axios.post(`${API}/stores`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
        toast.success('Store created successfully');
      }
      navigate('/seller/dashboard');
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
            onClick={() => navigate('/seller/dashboard')}
            data-testid="back-button"
            className="mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
          <h1 className="text-3xl font-bold text-gray-900">
            {isEdit ? 'Edit Store' : 'Create New Store'}
          </h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-xl border border-gray-200 p-8">
          <form onSubmit={handleSubmit} className="space-y-6" data-testid="store-form">
            <div className="space-y-2">
              <Label htmlFor="name">Store Name *</Label>
              <Input
                id="name"
                data-testid="store-name-input"
                placeholder="My Retail Store"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                className="h-11"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Address *</Label>
              <Input
                id="address"
                data-testid="store-address-input"
                placeholder="123 Main Street, City, State"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                required
                className="h-11"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="contact_number">Contact Number *</Label>
              <Input
                id="contact_number"
                data-testid="store-contact-input"
                placeholder="+1 234 567 8900"
                value={formData.contact_number}
                onChange={(e) => setFormData({ ...formData, contact_number: e.target.value })}
                required
                className="h-11"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="logo_url">Logo URL (optional)</Label>
              <Input
                id="logo_url"
                data-testid="store-logo-input"
                placeholder="https://example.com/logo.png"
                value={formData.logo_url}
                onChange={(e) => setFormData({ ...formData, logo_url: e.target.value })}
                className="h-11"
              />
              <p className="text-sm text-gray-500">Provide a URL to your store logo</p>
            </div>

            <div className="flex space-x-4 pt-4">
              <Button
                type="submit"
                data-testid="store-submit-button"
                disabled={loading}
                className="flex-1 h-11 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition-transform active:scale-95"
              >
                {loading ? 'Saving...' : isEdit ? 'Update Store' : 'Create Store'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/seller/dashboard')}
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