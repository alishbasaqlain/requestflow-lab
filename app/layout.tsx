import "./styles.css";
export const metadata = {
  title: "RequestFlow Lab · December close",
  description:
    "A month-end desk with sample clients and a simulated outbox. Try both sides of a document request.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
