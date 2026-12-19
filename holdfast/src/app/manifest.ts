import type { MetadataRoute } from "next";

// Lets people add TrowelPay to their phone's home screen like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TrowelPay",
    short_name: "TrowelPay",
    description: "Payment and holdback deadline tracking for Ontario contractors and subcontractors.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f4f2ee",
    theme_color: "#163a76",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
