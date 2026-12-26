import React, { Suspense, lazy } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { LoadingSpinner } from "../shared/components/LoadingSpinner";

import { PrivateRoute } from "./PrivateRoute";
import GlobalContextProvider from "./GlobalContextProvider";

// keep Home non-lazy for faster initial load
import HomePage from "./HomePage";

// lazy loaded components
const AuthPage = lazy(() => import("../features/auth/pages/AuthPage"));
const Layout = lazy(() => import("./Layout"));

const ChatPage = lazy(() => import("../features/chat/pages/ChatPage"));
const HistoryPage = lazy(() => import("../features/chat/pages/HistoryPage"));
const SettingsPage = lazy(() => import("../features/account/SettingsPage"));

const EmailVerificationPage = lazy(() => import("../features/auth/pages/EmailVerificationPage"));
const RequestEmailVerificationPage = lazy(
  () => import("../features/auth/pages/RequestEmailVerificationPage")
);
const PasswordChangePage = lazy(() => import("../features/auth/pages/PasswordChangePage"));

// Simple fallback UI
function PageFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <LoadingSpinner
        size="lg"
        className="border-gray-200 dark:border-gray-700 border-t-indigo-600 dark:border-t-indigo-400"
      />
    </div>
  );
}

function App() {
  return (
    <>
      <GlobalContextProvider>
        <Router>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/change/password" element={<PasswordChangePage />} />
              <Route path="/user/email" element={<RequestEmailVerificationPage />} />
              <Route path="/account/verify" element={<EmailVerificationPage />} />

              {/* Private Routes */}
              <Route element={<PrivateRoute />}>
                <Route path='/chat' element={<Layout><ChatPage /></Layout>} />
                <Route path="/chat/:sessionId" element={<Layout><ChatPage /></Layout>} />
                <Route path='/history' element={<Layout><HistoryPage /></Layout>} />
                <Route path='/settings' element={<Layout><SettingsPage /></Layout>} />
              </Route>
            </Routes>
          </Suspense>
        </Router>
      </GlobalContextProvider>

      <Toaster reverseOrder={false} />
    </>
  );
}

export default App;
