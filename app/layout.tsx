import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Desenlace | Central de atendimento",
  description: "Chamados acompanhados com clareza, prazos e histórico em cada etapa.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}
