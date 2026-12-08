import type { AccountServiceStore } from "./account-service";
import {
  findAccountByPhone,
  findAccountWithHashById,
  updateAccountName,
  updateAccountPassword,
  updateAccountPhone,
} from "./user-accounts";
import { countClaimedByAccount } from "./dosr/claims-store";

/** Production AccountServiceStore over user_accounts + dosr_pending_claims. */
export const productionAccountStore: AccountServiceStore = {
  findById: (id) => findAccountWithHashById(id),
  findByPhone: (phone) => findAccountByPhone(phone),
  updateName: (id, name) => updateAccountName(id, name),
  updatePhone: (id, phone) => updateAccountPhone(id, phone),
  updatePassword: (id, passwordHash) => updateAccountPassword(id, passwordHash),
  countClaimed: (accountId) => countClaimedByAccount(accountId),
};
