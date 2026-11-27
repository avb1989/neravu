import { actmsgs } from "./parts/actmsgs";
import { auth } from "./parts/auth";
import { autorem } from "./parts/autorem";
import { bulk } from "./parts/bulk";
import { common } from "./parts/common";
import { dashboard } from "./parts/dashboard";
import { elec } from "./parts/elec";
import { expenses } from "./parts/expenses";
import { exportmsgs } from "./parts/exportmsgs";
import { join } from "./parts/join";
import { wabot } from "./parts/wabot";
import { register } from "./parts/register";
import { settleMsgs } from "./parts/settle";
import { landing } from "./parts/landing";
import { flows } from "./parts/flows";
import { dupes } from "./parts/dupes";
import { rooms2 } from "./parts/rooms2";
import { leads } from "./parts/leads";
import { misc } from "./parts/misc";
import { nav } from "./parts/nav";
import { payments } from "./parts/payments";
import { paymodes } from "./parts/paymodes";
import { properties } from "./parts/properties";
import { publicPages } from "./parts/public";
import { settings } from "./parts/settings";
import { notice } from "./parts/notice";
import { wanotes } from "./parts/wanotes";
import { staff } from "./parts/staff";
import { tenantforms } from "./parts/tenantforms";
import { tenants } from "./parts/tenants";
import { pitch } from "./parts/pitch";
import { tips } from "./parts/tips";
import { billing } from "./parts/billing";
import { dashclear } from "./parts/dashclear";
import { bills } from "./parts/bills";
import { filters } from "./parts/filters";
import { upkeep } from "./parts/upkeep";
import { care } from "./parts/care";
import { carelog } from "./parts/carelog";
import { maint } from "./parts/maint";
import { money } from "./parts/money";
import { coverage } from "./parts/coverage";
import { command } from "./parts/command";
import { tasks } from "./parts/tasks";
import { bankcheck } from "./parts/bankcheck";
import { admin } from "./parts/admin";
import { home } from "./parts/home";
import { repairs } from "./parts/repairs";
import { mypg } from "./parts/mypg";
import { onboard } from "./parts/onboard";
import { paytabs } from "./parts/paytabs";
import { notifications } from "./parts/notifications";
import { maintenance } from "./parts/maintenance";

export const messages = {
  ...common,
  ...pitch,
  ...tips,
  ...billing,
  ...dashclear,
  ...bills,
  ...filters,
  ...upkeep,
  ...care,
  ...carelog,
  ...maint,
  ...money,
  ...coverage,
  ...command,
  ...tasks,
  ...bankcheck,
  ...admin,
  ...home,
  ...repairs,
  ...mypg,
  ...onboard,
  ...paytabs,
  ...notifications,
  ...maintenance,
  ...nav,
  ...auth,
  ...properties,
  ...dashboard,
  ...tenants,
  ...tenantforms,
  ...payments,
  ...join,
  ...wabot,
  ...register,
  ...settleMsgs,
  ...landing,
  ...flows,
  ...dupes,
  ...rooms2,
  ...leads,
  ...settings,
  ...notice,
  ...wanotes,
  ...publicPages,
  ...misc,
  ...expenses,
  ...paymodes,
  ...autorem,
  ...bulk,
  ...actmsgs,
  ...elec,
  ...staff,
  ...exportmsgs,
};

export type MsgKey = keyof typeof messages;
