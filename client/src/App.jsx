import { Navigate, Route, Routes } from "react-router-dom";
import Landing from "./pages/Landing.jsx";
import ModulePage from "./pages/ModulePage.jsx";
import PortalLayout from "./pages/PortalLayout.jsx";
import PortalOverview from "./pages/PortalOverview.jsx";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/portal" element={<PortalLayout />}>
        <Route index element={<PortalOverview />} />
        <Route path=":moduleId" element={<ModulePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
