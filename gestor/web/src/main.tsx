import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { useData } from "./api";
import { JobsPanel, Toasts } from "./ui";
import { Today } from "./pages/Today";
import { Plan } from "./pages/Plan";
import { Ideas } from "./pages/Ideas";
import { Posts } from "./pages/Posts";
import { PostEditor } from "./pages/PostEditor";
import { Kea } from "./pages/Kea";
import { Metrics } from "./pages/Metrics";
import { Accounts } from "./pages/Accounts";
import { Sources } from "./pages/Sources";
import { Corrections } from "./pages/Corrections";
import { CalendarPage } from "./pages/Calendar";
import { ClaudePage } from "./pages/Claude";
import { Comments } from "./pages/Comments";

// Hash router: #/hoje, #/plano, #/posts/<slug>, …
const useHash = () => {
  const [h, setH] = useState(location.hash.slice(1) || "/hoje");
  useEffect(() => {
    const on = () => setH(location.hash.slice(1) || "/hoje");
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return h;
};

const NAV = [
  ["/hoje", "Hoje"],
  ["/plano", "Plano"],
  ["/ideias", "Ideias"],
  ["/posts", "Posts"],
  ["/kea", "Revisão kea"],
  ["/paginas", "Páginas"],
  ["/metricas", "Métricas"],
  ["/comentarios", "Comentários"],
  ["/fontes", "Fontes"],
  ["/correcoes", "Correções"],
  ["/datas", "Datas CV"],
  ["/claude", "Claude"],
] as const;

function App() {
  const hash = useHash();
  const [, root, arg] = hash.split("/");
  const kea = useData<unknown[]>("/api/kea");
  const page = (() => {
    switch (`/${root}`) {
      case "/plano": return <Plan />;
      case "/ideias": return <Ideas />;
      case "/posts": return arg ? <PostEditor slug={decodeURIComponent(arg)} /> : <Posts />;
      case "/kea": return <Kea onChange={kea.reload} />;
      case "/paginas": return <Accounts />;
      case "/metricas": return <Metrics />;
      case "/comentarios": return <Comments />;
      case "/fontes": return <Sources />;
      case "/correcoes": return <Corrections />;
      case "/datas": return <CalendarPage />;
      case "/claude": return <ClaudePage />;
      default: return <Today />;
    }
  })();
  return (
    <div className="app">
      <nav className="nav">
        <div className="brand">
          <span className="brand-mark">?</span> Bô Sabia
        </div>
        {NAV.map(([href, label]) => (
          <a key={href} href={`#${href}`} className={`/${root}` === href ? "active" : ""}>
            {label}
            {href === "/kea" && kea.data?.length ? <span className="count">{kea.data.length}</span> : null}
          </a>
        ))}
      </nav>
      <main className="main">{page}</main>
      <JobsPanel />
      <Toasts />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
