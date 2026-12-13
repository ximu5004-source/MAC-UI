import { Navigate, Route, Routes, useLocation } from "react-router";
import { Layout } from "./components/layout";
import { Hub } from "./modules/Hub";
import { Home } from "./modules/Home";
import { WidgetView } from "./modules/resources/Widget/View";
import { pageRoutes, sections, widgetGroups, widgetRoute } from "./modules/Hub/catalog";

function ExistingEntry() {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const id = params.get("id") || "";
  if (pathname === "/widget" && id === "@macui/window-manager") return <Navigate to="/windows" replace />;
  if (pathname === "/widget" && !widgetGroups[id]) return <WidgetView />;
  const destination = pathname === "/widget"
    ? widgetRoute(id)
    : pathname === "/wallpaper"
    ? "/wallpapers?section=wallpapers"
    : pageRoutes[pathname] || "/appearance";
  const [path, query] = destination.split("?");
  const next = new URLSearchParams(query);
  params.forEach((value, key) => {
    if (key !== "id") next.set(key, value);
  });
  if (pathname === "/wallpaper" && id) next.set("wallpaper", id);
  return <Navigate to={next.size ? `${path}?${next}` : path!} replace />;
}

export function Routing() {
  return (
    <Routes>
      <Route Component={Layout}>
        <Route index Component={Home} />
        {sections.slice(1).map(({ route }) => <Route key={route} path={route} Component={Hub} />)}
        {Object.keys(pageRoutes).map((path) => <Route key={path} path={path} Component={ExistingEntry} />)}
        <Route path="widget" Component={ExistingEntry} />
        <Route path="wallpaper" Component={ExistingEntry} />
        <Route path="theme" element={<Navigate to="/appearance" replace />} />
        <Route path="resources/*" element={<Navigate to="/wallpapers?section=wallpapers" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
