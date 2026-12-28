// Made-up figures for testing.
const U = ['UpdatedBy', 'UpdatedAt'], S = ['sheet', ''];
module.exports = {
  App_Settings: [['Key', 'Value'], ['start_month', '2026-10'], ['start_tareq', 10000], ['start_faten', 5000], ['start_zeyad', 2000], ['deposit_day', 28], ['zakat_rate', 0.025], ['zakat_first', '2027-06-06'], ['zakat_shift', -11], ['bank_from', '2026-12-20'], ['bank_faten', '77'], ['gold_price', 40]],
  App_Rates: [['ID', 'Stream', 'Month', 'Once', 'Amount', ...U], ...['T', 'TZ', 'F', 'FZ'].map((s) => [s + '|2026-10|on', s, '2026-10', false, 50, ...S])],
  App_Deposits: [['ID', 'Month', 'Stream', 'Status', 'Amount', 'Date', ...U], ...['2026-10', '2026-11'].flatMap((m) => ['T', 'TZ', 'F', 'FZ'].map((s) => [m + '|' + s, m, s, 'received', 50, m + '-28', ...S]))],
  App_Investments: [['ID', 'Kind', 'Name', 'Start', 'StartApprox', 'Maturity', 'Debit', 'Fee', 'Tareq', 'Faten', 'Zeyad', 'Rate', 'Expected', 'Received', 'Profit', 'Deleted', ...U], ['inv-1', 'tbill', 'Sample T-bill', '2026-10-20', false, '2027-01-20', 9850, 9, 6000, 3000, 1000, '', '', '', '', false, ...S]],
  App_Moves: [['ID', 'Date', 'Owner', 'Type', 'Amount', 'Note', 'Deleted', ...U]],
  App_Gold: [['ID', 'Date', 'Cost', 'Weight', 'Deleted', ...U], ['gold-1', '2026-01-09', 400, 10, false, ...S]],
  App_ZakatGold: [['Year', 'Price', ...U]],
  App_Debts: [['ID', 'From', 'To', 'Amount', 'Note', 'Investment', 'Date', 'Settled', 'Deleted', ...U], ['debt-1', 'faten', 'tareq', 203, 'T-bill share and fee', 'inv-1', '2026-10-20', false, false, ...S], ['debt-2', 'zeyad', 'tareq', 3, 'T-bill fee', 'inv-1', '2026-10-20', false, false, ...S]],
  App_Bank: [['ID', 'Owner', 'Name', 'Balance', 'AsOf', ...U]],
  App_BankIn: [['ID', 'Bank', 'Owner', 'Amount', 'Date', 'Source', 'Result', ...U]],
  App_History: [['Owner', 'Kind', 'Label', 'In', 'Out'], ['zeyad', 'gift', 'Gifts', 1500, ''], ['zeyad', 'deposit', 'Earlier deposits', 900, '']]
};
