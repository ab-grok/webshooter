"use client";

import React from "react";
import { motion } from "framer-motion";
import Image from "next/image";

/**
 * Logo component - displays the application logo and name
 * Always visible in Header, independent of Navbar visibility
 */
function Logo() {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      whileHover={{ scale: 1.05 }}
      transition={{ type: "spring", stiffness: 80, damping: 5 }}
      className="flex items-center gap-2"
    >
      <div className="bg-primary/10 flex h-9 w-9 items-center justify-center rounded-lg">
        <Image
          src="/webshooter.png"
          width={50}
          height={50}
          alt="WebShooter logo"
        />
      </div>
      <span className="text-lg font-semibold tracking-tight">Web Shooter</span>
    </motion.div>
  );
}

export default Logo;
