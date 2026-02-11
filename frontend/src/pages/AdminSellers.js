import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import { API } from '../App';
import { Button } from '../components/ui/button';
import { ArrowLeft, UserCheck, UserX, Trash2, Store, DollarSign } from 'lucide-react';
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

export default function AdminSellers({ user, onLogout }) {
  const navigate = useNavigate();
  const [sellers, setSellers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSellers();
  }, []);

  const fetchSellers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/admin/sellers`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setSellers(response.data);
    } catch (error) {
      toast.error('Failed to fetch sellers');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (sellerId, currentStatus) => {
    try {
      const token = localStorage.getItem('token');
      await axios.put(`${API}/admin/sellers/${sellerId}/toggle-active`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success(`Seller ${currentStatus ? 'deactivated' : 'activated'} successfully`);
      fetchSellers();
    } catch (error) {
      toast.error('Failed to update seller status');
    }
  };

  const handleDeleteSeller = async (sellerId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API}/admin/sellers/${sellerId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Seller deleted successfully');
      fetchSellers();
    } catch (error) {
      toast.error('Failed to delete seller');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Button
            variant="ghost"
            onClick={() => navigate('/admin/dashboard')}
            data-testid="back-button"
            className="mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
          <h1 className="text-3xl font-bold text-gray-900">Seller Management</h1>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {loading ? (
          <div className="text-center py-12">
            <p className="text-gray-600">Loading sellers...</p>
          </div>
        ) : sellers.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-gray-200" data-testid="empty-sellers">
            <UserCheck className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No sellers registered</h3>
            <p className="text-gray-600">Sellers will appear here once they register</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left py-4 px-4 text-xs uppercase tracking-wider font-semibold text-gray-500">Seller</th>
                    <th className="text-left py-4 px-4 text-xs uppercase tracking-wider font-semibold text-gray-500">Email</th>
                    <th className="text-left py-4 px-4 text-xs uppercase tracking-wider font-semibold text-gray-500">Stores</th>
                    <th className="text-left py-4 px-4 text-xs uppercase tracking-wider font-semibold text-gray-500">Total Sales</th>
                    <th className="text-left py-4 px-4 text-xs uppercase tracking-wider font-semibold text-gray-500">Status</th>
                    <th className="text-right py-4 px-4 text-xs uppercase tracking-wider font-semibold text-gray-500">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sellers.map((seller) => (
                    <tr
                      key={seller.user_id}
                      data-testid={`seller-row-${seller.user_id}`}
                      className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                    >
                      <td className="py-4 px-4">
                        <p className="font-semibold text-gray-900">{seller.full_name}</p>
                        <p className="text-xs text-gray-500">ID: {seller.user_id.slice(0, 8)}</p>
                      </td>
                      <td className="py-4 px-4 text-sm text-gray-700">{seller.email}</td>
                      <td className="py-4 px-4">
                        <div className="flex items-center space-x-2">
                          <Store className="w-4 h-4 text-gray-400" />
                          <span className="font-semibold text-gray-900 font-data">{seller.stores_count}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center space-x-2">
                          <DollarSign className="w-4 h-4 text-green-600" />
                          <span className="font-semibold text-gray-900 font-data">${seller.total_sales?.toFixed(2) || '0.00'}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            seller.is_active
                              ? 'bg-green-100 text-green-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                          data-testid={`seller-status-${seller.user_id}`}
                        >
                          {seller.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleToggleActive(seller.user_id, seller.is_active)}
                            data-testid={`toggle-seller-${seller.user_id}`}
                            className={seller.is_active ? 'text-orange-600 border-orange-200 hover:bg-orange-50' : 'text-green-600 border-green-200 hover:bg-green-50'}
                          >
                            {seller.is_active ? (
                              <><UserX className="w-4 h-4 mr-1" /> Deactivate</>
                            ) : (
                              <><UserCheck className="w-4 h-4 mr-1" /> Activate</>
                            )}
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                data-testid={`delete-seller-${seller.user_id}`}
                                className="text-red-600 border-red-200 hover:bg-red-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Seller</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to delete "{seller.full_name}"? This will permanently delete all their stores, products, and sales data. This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDeleteSeller(seller.user_id)}
                                  className="bg-red-600 hover:bg-red-700"
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}