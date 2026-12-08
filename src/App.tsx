import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Landing from "./pages/Landing.tsx";
import UnitPanel from "./pages/UnitPanel.tsx";
import NotFound from "./pages/NotFound.tsx";
import { getUnitBySlug, getUnitByHost } from "@/config/units";
import { UnitProvider } from "@/context/UnitContext";

// Os defaults do TanStack Query v5 são agressivos para este painel: staleTime 0
// + refetchOnWindowFocus true significa que CADA volta de aba refaz a leitura
// inteira da agenda. Medido em 08/12/2026 na OdontoCompany Vila Helena: 973
// linhas / 586 KB por refetch, mais o parse de data linha a linha e o re-render
// do calendário. A recepção fica o dia alternando entre o WTS e o painel — era
// isto o "lento ao abrir o painel", não o banco (a leitura em si levava 63-378 ms).
//
// staleTime de 1 min mantém a atualização automática (a agenda muda por fora: bot
// de confirmação, agendamento pelo WhatsApp) mas colapsa a rajada: alt-tab
// repetido dentro do minuto é servido do cache. Também mata o fetch DUPLICADO que
// acontecia no load, quando montagem e foco caíam no mesmo segundo.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      // Uma falha de rede já era retentada 3x com backoff, o que empilhava em
      // cima de uma leitura que já estava lenta.
      retry: 1,
    },
  },
});

function UnitRoute() {
  const { slug } = useParams();
  const unit = getUnitBySlug(slug);
  if (!unit) return <NotFound />;
  return (
    <UnitProvider unit={unit}>
      <UnitPanel />
    </UnitProvider>
  );
}

// Rota "/": num subdomínio de cliente (macae.dominio, agendamento-macae.vercel.app)
// abre direto o painel da unidade. No host raiz redireciona para /admin, que é o
// único ponto de acesso à lista de todas as unidades (não exposta aos clientes).
function RootRoute() {
  const unit = getUnitByHost(typeof window !== "undefined" ? window.location.hostname : undefined);
  if (unit) {
    return (
      <UnitProvider unit={unit}>
        <UnitPanel />
      </UnitProvider>
    );
  }
  return <Navigate to="/admin" replace />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRoute />} />
          <Route path="/admin" element={<Landing />} />
          <Route path="/:slug" element={<UnitRoute />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
