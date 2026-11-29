import { RouterProvider } from 'react-router/dom';
import { ToastProvider } from '../components/ui/Toast';
import { HockeyDataProvider } from '../state/HockeyDataProvider';
import { router } from './router';

/** 데이터 Provider와 라우터 조합만 담당한다. */
export function App() {
  return (
    <HockeyDataProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </HockeyDataProvider>
  );
}
