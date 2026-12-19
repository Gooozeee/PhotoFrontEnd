import { useEffect } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import NavBar from './NavBar';
import { useScrollRestoration } from '../hooks/useScrollRestoration';

const Layout = () => {
  const { pathname, key } = useLocation();
  const navigationType = useNavigationType();

  useScrollRestoration({ locationKey: key, navigationType });

  // Start a new page at the top. A POP navigation is the back/forward button,
  // where the browser restores the previous position itself (and
  // useScrollRestoration re-applies it if the page was still loading).
  useEffect(() => {
    if (navigationType === 'POP') return;
    window.scrollTo(0, 0);
  }, [pathname, navigationType]);

  return (
    <>
      <NavBar />
      <Outlet />
    </>
  );
};

export default Layout;
