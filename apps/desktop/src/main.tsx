import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { getApiStatus, isNativeDesktop, restartApi, serviceUnavailable } from "./api/client";

function Desktop() {
  const [status, setStatus] = useState<"checking" | "ready" | "error">("checking");
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let active = true;
    const failed = () => { if (active) setStatus("error"); };
    window.addEventListener(serviceUnavailable, failed);
    void getApiStatus().then(result => {
      if (!active) return;
      if (result.status !== "ok") return failed();
      setGeneration(1);
      setStatus("ready");
    }).catch(failed);
    return () => { active = false; window.removeEventListener(serviceUnavailable, failed); };
  }, []);

  async function retry() {
    setStatus("checking");
    try {
      const result = await restartApi();
      if (result.status !== "ok") throw new Error();
      setGeneration(value => value + 1);
      setStatus("ready");
    } catch { setStatus("error"); }
  }
  return <>
    {generation > 0 && <App serviceGeneration={generation - 1} />}
    {status !== "ready" && <div className={generation ? "tv-reconnect" : "tv-launch"}>
      {status === "checking" ? <p role="status">正在启动本地旅行服务…</p> :
        <div role="alert">
          <strong>本地旅行服务未连接</strong>
          <p>重新启动会清空本次演示数据，保存在本机的行程不受影响。</p>
          <button className="tv-primary" onClick={retry}>重新启动服务</button>
        </div>}
    </div>}
  </>;
}

createRoot(document.getElementById("root")!).render(<StrictMode>{isNativeDesktop() ? <Desktop /> : <App />}</StrictMode>);
