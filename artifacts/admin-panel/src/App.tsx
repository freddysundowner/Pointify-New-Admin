import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/lib/auth";
import { MobileHeaderProvider } from "@/lib/mobile-header";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Shell } from "@/components/layout/Shell";
import NotFound from "@/pages/not-found";

import Login from "@/pages/login";
import Dashboard from "@/pages/dashboard";
import Statistics from "@/pages/statistics";
import Users from "@/pages/users";
import UserShops from "@/pages/user-shops";
import Shops from "@/pages/shops";
import Categories from "@/pages/categories";
import Partners from "@/pages/partners";
import ConnectedSystems from "@/pages/connected-systems";
import Team from "@/pages/team";
import PartnerDetail from "@/pages/partner-detail";
import Leads from "@/pages/leads";
import Products from "@/pages/products";
import Attendants from "@/pages/attendants";
import Sales from "@/pages/sales";
import Purchases from "@/pages/purchases";
import Packages from "@/pages/packages";
import Subscriptions from "@/pages/subscriptions";
import PaymentsReceived from "@/pages/payments-received";
import SMS from "@/pages/sms";
import WhatsApp from "@/pages/whatsapp";
import Email from "@/pages/email";
import AiLogs from "@/pages/ai-logs";
import Settings from "@/pages/settings";
import ApiKeys from "@/pages/api-keys";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

function ProtectedRoute({ component: Component, perm }: { component: React.ComponentType; perm?: string }) {
  const { isAuthenticated, can, access } = useAuth();
  if (!isAuthenticated) return <Redirect to="/login" />;
  // until the server has said what this person may do, show nothing rather than a flash of "no access"
  const known = Boolean(access);
  return (
    <Shell>
      {!perm || can(perm) ? <Component /> : known ? <NoAccess /> : null}
    </Shell>
  );
}

function NoAccess() {
  const { access, userdata } = useAuth();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-semibold">Welcome{access?.name || userdata?.username ? `, ${access?.name || userdata?.username}` : ""}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your role ({access?.roleName ?? "none"}) does not include this page. Use the menu for what you can open, or ask a super admin to change your role.
      </p>
    </div>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/"><ProtectedRoute component={Dashboard} perm="overview.view" /></Route>
      <Route path="/statistics"><ProtectedRoute component={Statistics} perm="overview.view" /></Route>
      <Route path="/users"><ProtectedRoute component={Users} perm="users.view" /></Route>
      <Route path="/users/:id/shops"><ProtectedRoute component={UserShops} perm="users.view" /></Route>
      <Route path="/shops"><ProtectedRoute component={Shops} perm="shops.view" /></Route>
      <Route path="/categories"><ProtectedRoute component={Categories} perm="shops.view" /></Route>
      <Route path="/partners"><ProtectedRoute component={Partners} perm="partners.view" /></Route>
      <Route path="/connected-systems"><ProtectedRoute component={ConnectedSystems} perm="integrations.view" /></Route>
      <Route path="/partners/:id"><ProtectedRoute component={PartnerDetail} perm="partners.view" /></Route>
      <Route path="/leads"><ProtectedRoute component={Leads} perm="leads.view" /></Route>
      <Route path="/products"><ProtectedRoute component={Products} perm="products.view" /></Route>
      <Route path="/attendants"><ProtectedRoute component={Attendants} perm="attendants.view" /></Route>
      <Route path="/sales"><ProtectedRoute component={Sales} perm="sales.view" /></Route>
      <Route path="/purchases"><ProtectedRoute component={Purchases} perm="sales.view" /></Route>
      <Route path="/packages"><ProtectedRoute component={Packages} perm="packages.view" /></Route>
      <Route path="/subscriptions"><ProtectedRoute component={Subscriptions} perm="subscriptions.view" /></Route>
      <Route path="/payments-received"><ProtectedRoute component={PaymentsReceived} perm="payments.view" /></Route>
      <Route path="/sms"><ProtectedRoute component={SMS} perm="messaging.view" /></Route>
      <Route path="/whatsapp"><ProtectedRoute component={WhatsApp} perm="messaging.view" /></Route>
      <Route path="/email"><ProtectedRoute component={Email} perm="messaging.view" /></Route>
      <Route path="/ai-logs"><ProtectedRoute component={AiLogs} perm="insights.view" /></Route>
      <Route path="/settings"><ProtectedRoute component={Settings} perm="settings.view" /></Route>
      <Route path="/team"><ProtectedRoute component={Team} perm="super" /></Route>
      <Route path="/api-keys"><ProtectedRoute component={ApiKeys} perm="integrations.view" /></Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ErrorBoundary>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <AuthProvider>
              <MobileHeaderProvider>
                <Router />
              </MobileHeaderProvider>
            </AuthProvider>
          </WouterRouter>
        </ErrorBoundary>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
