"use client";

import { usePathname } from "next/navigation";
import Navbar from "./Navbar";
import Footer from "./Footer";
import FloatingContact from "./FloatingContact";

export default function SiteShell({ children }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");
  const isWalk = pathname?.includes("/walkthrough");

  if (isAdmin) {
    return children;
  }

  return (
    <>
      <Navbar />
      <main className="flex-1">{children}</main>
      {isWalk ? null : <Footer />}
      {isWalk ? null : <FloatingContact />}
    </>
  );
}
