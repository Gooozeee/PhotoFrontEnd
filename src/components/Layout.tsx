import { useEffect } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import NavBar from './NavBar';

const Layout = () => {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  // Start a new page at the top. A POP navigation is the back/forward button,
  // where the browser restores the previous scroll position itself.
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
