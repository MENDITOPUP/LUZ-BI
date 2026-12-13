import {Suspense} from "react";
import ReturnClient from "./return-client";
export default function ReturnPage(){return <Suspense fallback={<main className="center"><div className="panel login">Vérification…</div></main>}><ReturnClient/></Suspense>}
