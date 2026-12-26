import { lazy, Suspense, type ReactNode } from "react";
import { HelmetProvider } from "react-helmet-async";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAuthStore } from "./store/useAuthStore";
import Home from "./pages/Home";

const Login = lazy(() => import("./pages/Login"));
const Map = lazy(() => import("./pages/Map"));
const VirtualList = lazy(() => import("./pages/VirtualList"));
const BlogHome = lazy(() => import("./pages/Blog"));
const BlogDetail = lazy(() => import("./pages/Blog/Detail"));
const BlogEditor = lazy(() => import("./pages/Blog/Editor"));
const BlogManage = lazy(() => import("./pages/Blog/Manage"));
const Test = lazy(() => import("./pages/Test"));
const Scores = lazy(() => import("./pages/Scores"));

const ICP_BEIAN_URL = "https://beian.miit.gov.cn/";
const ICP_BEIAN_NUMBER = "沪ICP备2026036429号";

const page = (children: ReactNode, label: string) => (
  <Suspense fallback={<div className="route-loading">正在打开{label}…</div>}>
    {children}
  </Suspense>
);

const RequireBlogAdmin = ({ children }: { children: ReactNode }) => {
  const isAdmin = useAuthStore((state) => state.isAdmin);
  const redirect = `${window.location.pathname}${window.location.search}`;
  return isAdmin ? children : <Navigate to={`/login?redirect=${encodeURIComponent(redirect)}`} replace />;
};

function App() {
  return (
    <HelmetProvider>
      <BrowserRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/map" element={page(<Map />, "地图")} />
          <Route path="/login" element={page(<Login />, "登录页")} />
          <Route path="/scores" element={page(<Scores />, "台球比分")} />
          <Route path="/scores/new" element={page(<Scores key="cinema" cinema />, "台球比分")} />
          <Route path="/blog" element={page(<BlogHome />, "知识博客")} />
          <Route
            path="/blog/manage"
            element={<RequireBlogAdmin>{page(<BlogManage />, "知识博客")}</RequireBlogAdmin>}
          />
          <Route
            path="/blog/write"
            element={<RequireBlogAdmin>{page(<BlogEditor />, "知识博客")}</RequireBlogAdmin>}
          />
          <Route
            path="/blog/edit/:id"
            element={<RequireBlogAdmin>{page(<BlogEditor />, "知识博客")}</RequireBlogAdmin>}
          />
          <Route path="/blog/:slug" element={page(<BlogDetail />, "知识博客")} />
          <Route path="/virtualList" element={page(<VirtualList />, "虚拟列表")} />
          <Route path="/test" element={page(<Test />, "测试页")} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <a
          className="icp-footer-link"
          href={ICP_BEIAN_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`打开工信部备案管理系统：${ICP_BEIAN_NUMBER}`}
        >
          {ICP_BEIAN_NUMBER}
        </a>
      </BrowserRouter>
    </HelmetProvider>
  );
}

export default App;
