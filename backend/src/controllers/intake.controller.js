const { getPublicScript } = require('../intake/intakeScript');
const {
  MIN_PROJECT_PRICE,
  STARTER_PACKAGE_SHOW_BELOW,
  STARTER_PACKAGE,
} = require('../intake/pricing');

// Fixed data from the code, so there is no service or repository behind it.
function getScript(req, res) {
  res.status(200).json({
    script: getPublicScript(),
    pricing: {
      minProjectPrice: MIN_PROJECT_PRICE,
      starterPackageShowBelow: STARTER_PACKAGE_SHOW_BELOW,
      starterPackage: STARTER_PACKAGE,
    },
  });
}

module.exports = { getScript };
