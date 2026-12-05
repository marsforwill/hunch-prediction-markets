import "./polyfills";
import "./index.css";

void import("./App").then(({ default: App }) => {
  void import("react").then(({ StrictMode }) => {
    void import("react-dom/client").then(({ createRoot }) => {
      createRoot(document.getElementById("root")!).render(
        <StrictMode>
          <App />
        </StrictMode>,
      );
    });
  });
});
