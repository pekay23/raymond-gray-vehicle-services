import { createRoot } from "react-dom/client";
import { CustomerCatchment } from "../../src/components/customer/CustomerCatchment";
import { CatchmentJourney } from "../../src/app/book/catchment/CatchmentJourney";
import { CatchmentTracking } from "../../src/app/book/catchment/track/CatchmentTracking";
const params = new URLSearchParams(location.search);
createRoot(document.getElementById("root")!).render(params.has("account")
  ? <CustomerCatchment mode="journey" available />
  : params.has("track")
  ? <CatchmentTracking initialReference="00000000-0000-4000-8000-000000000001" available acceptanceReady />
  : <CatchmentJourney available />);
