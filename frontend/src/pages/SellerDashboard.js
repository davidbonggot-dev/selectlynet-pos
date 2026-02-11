import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import { API } from '../App';
import { Button } from '../components/ui/button';
import { Store, Plus, Edit, Trash2, Package, ShoppingCart, BarChart3, LogOut } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '../components/ui/alert-dialog';

export default function SellerDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStores();
  }, []);

  const fetchStores = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/stores`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setStores(response.data);
    } catch (error) {
      toast.error('Failed to fetch stores');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStore = async (storeId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API}/stores/${storeId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Store deleted successfully');
      fetchStores();
    } catch (error) {
      toast.error('Failed to delete store');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center">
              <Store className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">SelectlyNet POS</h1>
              <p className="text-sm text-gray-600">Seller Dashboard</p>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-right">
              <p className="text-sm font-medium text-gray-900">{user?.full_name}</p>
              <p className="text-xs text-gray-600">{user?.email}</p>
            </div>
            <Button variant="outline" size="sm" onClick={onLogout} data-testid="logout-button">
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">My Stores</h2>
            <p className="text-gray-600 mt-1">Manage all your store locations</p>
          </div>
          <Button
            onClick={() => navigate('/seller/stores/new')}
            data-testid="create-store-button"
            className="bg-indigo-600 hover:bg-indigo-700 text-white h-11 px-6 rounded-lg font-medium transition-transform active:scale-95"
          >
            <Plus className="w-5 h-5 mr-2" />
            Create Store
          </Button>
        </div>

        {loading ? (
          <div className="text-center py-12">
            <p className="text-gray-600">Loading stores...</p>
          </div>
        ) : stores.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-gray-200" data-testid="empty-stores">
            <Store className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No stores yet</h3>
            <p className="text-gray-600 mb-6">Create your first store to get started</p>
            <Button
              onClick={() => navigate('/seller/stores/new')}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Plus className="w-5 h-5 mr-2" />
              Create Your First Store
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {stores.map((store) => (
              <div
                key={store.store_id}
                data-testid={`store-card-${store.store_id}`}
                className="bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-lg transition-all duration-300 hover:-translate-y-1"
              >
                <div className="h-32 bg-gradient-to-br from-indigo-500 to-indigo-700 relative">
                  {store.logo_url ? (
                    <img src={store.logo_url} alt={store.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Store className="w-12 h-12 text-white opacity-50" />
                    </div>
                  )}
                </div>

                <div className="p-6">
                  <h3 className="text-xl font-bold text-gray-900 mb-2">{store.name}</h3>
                  <p className="text-sm text-gray-600 mb-1">{store.address}</p>
                  <p className="text-sm text-gray-600 mb-4">{store.contact_number}</p>

                  <div className="grid grid-cols-3 gap-2 mb-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/seller/stores/${store.store_id}/products`)}
                      data-testid={`view-products-${store.store_id}`}
                      className="flex items-center justify-center"
                    >
                      <Package className="w-4 h-4 mr-1" />
                      Products
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/seller/stores/${store.store_id}/pos`)}
                      data-testid={`open-pos-${store.store_id}`}
                      className="flex items-center justify-center bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100"
                    >
                      <ShoppingCart className="w-4 h-4 mr-1" />
                      POS
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/seller/stores/${store.store_id}/reports`)}
                      data-testid={`view-reports-${store.store_id}`}
                      className="flex items-center justify-center"
                    >
                      <BarChart3 className="w-4 h-4 mr-1" />
                      Reports
                    </Button>
                  </div>

                  <div className="flex space-x-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/seller/stores/${store.store_id}/edit`)}
                      data-testid={`edit-store-${store.store_id}`}
                      className="flex-1"
                    >
                      <Edit className="w-4 h-4 mr-1" />
                      Edit
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          data-testid={`delete-store-${store.store_id}`}
                          className="text-red-600 border-red-200 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete Store</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to delete "{store.name}"? This will permanently delete all products and sales data.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteStore(store.store_id)}
                            className="bg-red-600 hover:bg-red-700"
                          >
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}