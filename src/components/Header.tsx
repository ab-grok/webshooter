// TODO:
// Mobile Adaptation of Logo
// Implement timer logic

import React, { useState, useCallback, useRef } from "react";
import Navbar, { NavbarProps } from "./Navbar";
import Logo from "./Logo";

const Header = (navbarProps: Omit<NavbarProps, "showNavbar">) => {
  const [showNavbar, setShowNavbar] = useState(true);
  const hideTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Handle mouse leave - hide navbar after 5 second timeout
  const handleMouseLeave = useCallback(() => {
    hideTimeout.current = setTimeout(() => {
      setShowNavbar(false);
    }, 5000);
  }, []);

  // Handle mouse enter - show navbar immediately and clear timeout
  const handleMouseEnter = useCallback(() => {
    if (hideTimeout.current) {
      clearTimeout(hideTimeout.current);
      hideTimeout.current = null;
    }
    setShowNavbar(true);
  }, []);

  return (
    <div
      className="sticky top-3 z-50 mx-auto flex h-1/15 w-full max-w-7xl items-center gap-3 px-4"
      onMouseLeave={handleMouseLeave}
      onMouseEnter={handleMouseEnter}
    >
      <div className="">
        <Logo />
      </div>
      <Navbar {...navbarProps} showNavbar={showNavbar} />
    </div>
  );
};

export default React.memo(Header);
