import type { Metadata } from "next";
import { Bricolage_Grotesque, DM_Sans, Instrument_Serif } from "next/font/google";
import "./globals.css";

// Fontes do DESIGN.md: Bricolage (títulos), DM Sans (texto), Instrument Serif itálico (destaques)
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], weight: ["600", "700", "800"] });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });
const instrument = Instrument_Serif({ variable: "--font-instrument", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: { default: "fragranGSI", template: "%s · fragranGSI" },
  description: "Perfumaria online com stock em tempo real e fatura no teu email logo após o pagamento.",
};

// Cortina de entrada (EntryCurtain): corre antes de pintar a página, para não piscar.
// Em "/" e sem fg-curtain=1 nesta sessão, marca o <html> com data-cortina e o CSS mostra-a.
// Quem entra por um link direto para outra página já não a vê nesta sessão.
const CORTINA_SCRIPT = `try{var k="fg-curtain";if(location.pathname==="/"){if(sessionStorage.getItem(k)!=="1")document.documentElement.setAttribute("data-cortina","")}else sessionStorage.setItem(k,"1")}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt" data-scroll-behavior="smooth" className={`${bricolage.variable} ${dmSans.variable} ${instrument.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: CORTINA_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
