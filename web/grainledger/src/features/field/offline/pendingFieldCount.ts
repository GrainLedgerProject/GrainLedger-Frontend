import { getQueuedFarmerCount } from "./farmerQueue";
import { getQueuedProcurementCount } from "./procurementQueue";

export async function getPendingFieldCount() {
  const [farmers, receipts] = await Promise.all([
    getQueuedFarmerCount(),
    getQueuedProcurementCount(),
  ]);
  return farmers + receipts;
}
