/**
 * What: Places the vertical navigation rail at the viewport's left edge.
 * Why: The rail floats above the gallery and expands without shifting its content.
 * Edge Case: A fixed width wrapper prevents the transparent header from blocking gallery input.
 */
"use client";

import React from "react";
import Navbar, { type NavbarProps } from "./Navbar";

function Header(props: NavbarProps) {
  return (
    <header className="fixed inset-y-3 left-3 z-50 w-fit">
      <Navbar {...props} />
    </header>
  );
}

export default React.memo(Header);
