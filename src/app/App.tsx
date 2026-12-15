import { RouterProvider } from 'react-router';
import { IconContext } from '@phosphor-icons/react';
import { HelmetProvider } from 'react-helmet-async';
import { router } from './routes';
import { AuthProvider } from './contexts/AuthContext';

export default function App() {
  return (
    <HelmetProvider>
      <IconContext.Provider value={{ weight: 'fill' }}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </IconContext.Provider>
    </HelmetProvider>
  );
}
