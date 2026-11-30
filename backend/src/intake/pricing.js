// Prices in Philippine pesos. The server owns these numbers; the browser only displays them.

const MIN_PROJECT_PRICE = 5000;
const MAX_BUDGET_AMOUNT = 100000000;
// A typed budget below this is shown the starter package.
const STARTER_PACKAGE_SHOW_BELOW = 25000;

const STARTER_PACKAGE = {
  price: MIN_PROJECT_PRICE,
  includes: [
    'One-page website',
    'Mobile-friendly design',
    'Contact form',
    'Simple template-based design',
  ],
  excludes: [
    'User login',
    'Online payments',
    'Admin dashboard',
    'Custom design',
    'Writing the content',
  ],
  clientSupplies: ['Text', 'Photos'],
};

module.exports = {
  MIN_PROJECT_PRICE,
  MAX_BUDGET_AMOUNT,
  STARTER_PACKAGE_SHOW_BELOW,
  STARTER_PACKAGE,
};
