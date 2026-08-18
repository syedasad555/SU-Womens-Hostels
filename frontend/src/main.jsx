import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import axios from 'axios';
import './index.css';

// If the backend rejects a token (invalid/expired), clear localStorage so
// the app doesn't keep retrying with the same bad JWT.
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    if (status === 401) {
      try {
        localStorage.removeItem('token');
        localStorage.removeItem('studentId');
        localStorage.removeItem('studentRollNumber');
        localStorage.removeItem('studentName');
        localStorage.removeItem('studentYear');

        localStorage.removeItem('facultyToken');
        localStorage.removeItem('facultyData');
        localStorage.removeItem('facultyAuthenticated');

        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminData');
        localStorage.removeItem('adminAuthenticated');
      } catch {
        // Ignore storage errors (private mode etc.)
      }
    }
    return Promise.reject(error);
  }
);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
