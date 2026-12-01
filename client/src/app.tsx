/* eslint-disable @lark-apaas/require-app-container -- Standalone Aliyun deployment owns its QueryClient and router shell. */
import React, { lazy, useEffect } from 'react';
import {
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';

import Layout from './components/Layout';
import HomePage from './pages/HomePage/HomePage';
import AdminGuard from './components/AdminGuard';
import SiteAuthGuard from './components/SiteAuthGuard';

const SeriesDetailPage = lazy(
  () => import('./pages/SeriesDetailPage/SeriesDetailPage'),
);
const CategoryPage = lazy(
  () => import('./pages/CategoryPage/CategoryPage'),
);
const PhotosPage = lazy(
  () => import('./pages/PhotosPage/PhotosPage'),
);
const VideosPage = lazy(
  () => import('./pages/VideosPage/VideosPage'),
);
const AboutPage = lazy(
  () => import('./pages/AboutPage/AboutPage'),
);
const CooperationPage = lazy(
  () => import('./pages/CooperationPage/CooperationPage'),
);
const JourneyPage = lazy(
  () => import('./pages/JourneyPage/JourneyPage'),
);
const NotFound = lazy(() => import('./pages/NotFound/NotFound'));

const DashboardPage = lazy(
  () => import('./pages/DashboardPage/DashboardPage'),
);

const AdminPage = lazy(
  () => import('./pages/AdminPage/AdminPage'),
);
const AdminLoginPage = lazy(
  () => import('./pages/AdminLoginPage/AdminLoginPage'),
);

const RouteFallback = () => (
  <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
    正在加载页面…
  </div>
);

const RoutesComponent = () => {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;
    const meta = path.startsWith('/series/')
      ? {
          title: '影像系列 | 鹿野摄影',
          description: '浏览鹿野的摄影系列与作品。',
        }
      : path.startsWith('/category/')
        ? {
            title: '作品分类 | 鹿野摄影',
            description: '按主题浏览鹿野的摄影作品。',
          }
        : path.startsWith('/works/photos')
          ? {
              title: '图片作品 | 鹿野摄影',
              description: '浏览鹿野的精选摄影作品。',
            }
          : path.startsWith('/works/videos')
            ? {
                title: '视频作品 | 鹿野摄影',
                description: '浏览鹿野的动态影像作品。',
              }
            : path === '/about'
              ? {
                  title: '关于摄影师 | 鹿野摄影',
                  description: '了解鹿野的摄影经历、创作理念与个人档案。',
                }
              : path === '/cooperation'
                ? {
                    title: '商业合作 | 鹿野摄影',
                    description: '摄影、品牌影像与旅拍合作联系。',
                  }
              : path === '/journey'
                ? {
                    title: '时间历程 | 鹿野摄影',
                    description: '浏览鹿野的摄影经历、荣誉与展览时间线。',
                  }
              : path.startsWith('/dashboard')
                ? {
                    title: '个人中心 | 鹿野摄影',
                    description: '管理我的账号。',
                  }
                : path.startsWith('/admin')
                  ? {
                      title: '作品管理 | 鹿野摄影',
                      description: 'PhotoBlock 作品管理后台。',
                    }
                  : {
                      title: '鹿野 | Fine Art Photography',
                      description:
                        '鹿野摄影作品集，以光影记录风景、人物与时间的静默诗行。',
                    };
    document.title = meta.title;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', meta.description);
  }, [location.pathname]);

  return (
    <React.Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="series/:id" element={<SeriesDetailPage />} />
          <Route path="category/:id" element={<CategoryPage />} />
          <Route path="works/photos" element={<PhotosPage />} />
          <Route path="works/videos" element={<VideosPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="journey" element={<JourneyPage />} />
          <Route path="cooperation" element={<CooperationPage />} />
          <Route
            path="dashboard/*"
            element={
              <SiteAuthGuard>
                <DashboardPage />
              </SiteAuthGuard>
            }
          />
          <Route path="admin/login" element={<AdminLoginPage />} />
          <Route
            path="admin/*"
            element={
              <AdminGuard>
                <AdminPage />
              </AdminGuard>
            }
          />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </React.Suspense>
  );
};

export default RoutesComponent;
