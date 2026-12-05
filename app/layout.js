import "./globals.css";
import { appIcons, appManifest, appViewport } from "./metadata";

export const metadata = {
  title: "CHINMAY CLASSES",
  description: "Teacher learning management",
  icons: appIcons,
  manifest: appManifest,
  appleWebApp: { capable: true, title: "CHINMAY CLASSES", statusBarStyle: "default" },
};
export const viewport = appViewport;
export default function RootLayout({ children }) {
  return (<html lang="en"><body>{children}</body></html>);
}
