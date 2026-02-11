import { useEffect, useState } from 'react';
import '@/App.css';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import axios from 'axios';
import { toast } from 'sonner';
import Login from './pages/Login';
import Register from './pages/Register';
import SellerDashboard from './pages/SellerDashboard';
import StoreForm from './pages/StoreForm';
import ProductList from './pages/ProductList';
import ProductForm from './pages/ProductForm';
import POSInterface from './pages/POSInterface';
import Reports from './pages/Reports';
import AdminDashboard from './pages/AdminDashboard';
import AdminSellers from './pages/AdminSellers';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

// Global axios interceptor for session management
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && window.location.pathname !== '/login' && window.location.pathname !== '/register') {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      toast.error('Session expired. Please login again.');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

function ProtectedRoute({ children, requiredRole }) {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function App() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    window.location.href = '/login';
  };

  return (
    <div className="App">
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login setUser={setUser} />} />
          <Route path="/register" element={<Register setUser={setUser} />} />
          
          <Route
            path="/seller/dashboard"
            element={
              <ProtectedRoute requiredRole="seller">
                <SellerDashboard user={user} onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/stores/new"
            element={
              <ProtectedRoute requiredRole="seller">
                <StoreForm user={user} onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/stores/:storeId/edit"
            element={
              <ProtectedRoute requiredRole="seller">
                <StoreForm user={user} onLogout={handleLogout} isEdit />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/stores/:storeId/products"
            element={
              <ProtectedRoute requiredRole="seller">
                <ProductList user={user} onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/stores/:storeId/products/new"
            element={
              <ProtectedRoute requiredRole="seller">
                <ProductForm user={user} onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/stores/:storeId/products/:productId/edit"
            element={
              <ProtectedRoute requiredRole="seller">
                <ProductForm user={user} onLogout={handleLogout} isEdit />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/stores/:storeId/pos"
            element={
              <ProtectedRoute requiredRole="seller">
                <POSInterface user={user} onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/stores/:storeId/reports"
            element={
              <ProtectedRoute requiredRole="seller">
                <Reports user={user} onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminDashboard user={user} onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/sellers"
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminSellers user={user} onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/"
            element={
              user ? (
                user.role === 'seller' ? (
                  <Navigate to="/seller/dashboard" replace />
                ) : (
                  <Navigate to="/admin/dashboard" replace />
                )
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" richColors />
    </div>
  );
}

export default App;