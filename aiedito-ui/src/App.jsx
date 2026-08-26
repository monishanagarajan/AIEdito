import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import MyDocuments from "./pages/MyDocuments";
import Settings from "./pages/Settings";
import RecentFiles from "./pages/RecentFiles";
import HelpSupport from "./pages/HelpSupport";
import DocumentEditor from "./pages/DocumentEditor";
import UploadDocument from "./pages/UploadDocument";
import Preview from "./pages/Preview";

function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* Public Pages */}
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        {/* Dashboard Pages */}
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/documents" element={<MyDocuments />} />
        <Route path="/settings" element={<Settings />} />

        <Route path="/recent" element={<RecentFiles />} />
        <Route path="/help" element={<HelpSupport />} />
        <Route path="/editor" element={<DocumentEditor />} />
        <Route path="/upload" element={<UploadDocument />} />
        <Route path="/preview" element={<Preview />} />

      </Routes>
    </BrowserRouter>
  );
}

export default App;