import { chromium } from "playwright";
import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

console.log("Loading..");

// Whole-name match only: "Vehicles", "New Vehicles", "New".
// Without ^ and $, any link with "new" anywhere in its name matched
// (like an accessibility link that "opens in a new window").
const vehicleStartsEndsWith = /^\s*(new\s+)?vehicles\s*$|^\s*new\s*$/i;

const gridHoldingModels =
  '[data-context*="vehicle" i],[class*="vehicle-card" i], [class*="vehicle card" i], [class*="card vehicle" i], [class*="card-vehicle" i]';

const openCarPageAttributes = /explore|view details|shop|build|learn more/i;

function possibleVehicleLocators(page) {
  const nav = page.locator("nav, header");
  return [
    nav.getByRole("link", { name: vehicleStartsEndsWith }),
    nav.getByRole("button", { name: vehicleStartsEndsWith }),
    nav.getByRole("menuitem", { name: vehicleStartsEndsWith }),
  ];
}

async function findVehicleAttributes(page) {
  console.log("Looking for the word Vehicle or New in nav");
  try {
    await page
      .locator("nav, header")
      .locator("visible=true")
      .first()
      .waitFor({ state: "visible", timeout: 5000 });
  } catch {
    console.log("No visible nav/header found");
    return false;
  }
  console.log("Await for nav/header done");

  let count = 0;

  for (const loc of possibleVehicleLocators(page)) {
    const el = loc.locator("visible=true").first();
    if (await el.count()) {
      await el.click();
      console.log("Found link titled Vehicles or New and clicked");
      count++;
      return true;
    }
  }

  if (count === 0) {
    return false;
  } else {
    return true;
  }
}

function exploreButtonIn(scope) {
  return scope
    .getByRole("link", { name: openCarPageAttributes })
    .or(scope.getByRole("button", { name: openCarPageAttributes }))
    .locator("visible=true")
    .first();
}

async function clickExplore(page) {
  console.log("Looking for a vehicle to explore");
  const cards = page.locator(gridHoldingModels);

  const alreadyShowing = exploreButtonIn(cards).or(
    exploreButtonIn(page.locator("nav, header")),
  );
  if (await isShown(alreadyShowing, "visible", 3000)) {
    await alreadyShowing.first().click();
    console.log("Explore was already showing, clicked it");
    return true;
  }

  const card = cards.locator("visible=true").first();
  if (!(await isShown(card, "visible", 5000))) {
    console.log("No vehicle cards found");
    return false;
  }

  await card.hover();
  const exploreOnHover = exploreButtonIn(card);
  if (await isShown(exploreOnHover, "visible", 2000)) {
    await exploreOnHover.click();
    console.log("Hovered card, clicked Explore");
    return true;
  }

  const urlBefore = page.url();
  await card.click();
  const exploreAfterClick = exploreButtonIn(card);
  if (await isShown(exploreAfterClick, "visible", 3000)) {
    await exploreAfterClick.first().click();
    console.log("Clicked card, then clicked Explore");
    return true;
  }

  if (page.url() !== urlBefore) {
    console.log("Card click opened the vehicle page directly");
    return true;
  }

  console.log("Couldn't find a way to explore a vehicle");
  return false;
}

const requestQuote =
  /request a quote|request quote|check availability|get a local price/i;

async function checkAvailability(page) {
  console.log("Looking for button/link to request a quote");

  const quoteHere = page
    .getByRole("link", { name: requestQuote })
    .or(page.getByRole("button", { name: requestQuote }))
    .locator("visible=true")
    .first();

  try {
    await quoteHere
      .getByRole("link", { name: requestQuote })
      .or(page.getByRole("button", { name: requestQuote }))
      .waitFor({ state: "visible", timeout: 5000 });
  } catch {
    return false;
  }

  console.log("Clicking button to get quote");

  await quoteHere.click();
  return true;
}

async function getDealershipZip(page) {
  const requestZip = page.locator(
    '[class*="zipcode" i], [class*="zip" i], [data-geo-fail="location" i]',
  );

  let zip = "";

  if (await requestZip.count()) {
    zip = requestZip.first().textContent();
    return zip;
  } else if (!requestZip) {
    const footerZip = page
      .locator('address, footer,  [class*="address" i')
      .first();
    if (footerZip.count()) {
      zip = footerZip.textContent();
      return zip;
    }
  }
  return null;
}

async function checkIfExtraInfoNeededToFillOutForm(page) {
  console.log("Checking if extra is needed such as model, trim, retailer");
  const extraFormInput = [
    {
      title: "Model",
      locator: page.locator(['title*="model" i']),
    },
    {
      title: "Trim",
      locator: page.locator(['title*="trim" i']),
    },

    {
      title: "Retailer",
      locator: page.locator(['title*="retailer" i']),
    },
  ];

  for (const { title, locator } of extraFormInput) {
    if (await locator.first().isVisible()) {
      await locator.click();
      const firstOption = locator.locator("option[value]").first();
      const optionValue = await firstOption.getAttribute("value");
      await locator.selectOption(optionValue);
      console.log(`Filled out ${title}`);
    }
    continue;
  }
  return;
}

async function fillForm(page) {
  const possibleFormPopupNames =
    '[data-testid*="checkavailability" i], [class*="form" i], [aria-label*="form" i], [data-component*="inquiry" i]';

  const formToFill = page.locator(possibleFormPopupNames).first();

  try {
    await formToFill.waitFor({ state: "visible", timeout: 5000 });
  } catch {
    console.log("Can't find form to fill out");
    return false;
  }

  const fakeUser = {
    first: "Test",
    last: "Lead",
    phone: "847-654-3210",
    email: "test@gmail.com",
  };

  const zip = await getDealershipZip(page);

  const formText = [
    {
      title: "Email",
      locator: page.locator('input[type="email" i], input[name*="email" i]'),
      value: fakeUser.email,
    },
    {
      title: "First name",
      locator: page.locator(
        'input[name*="firstName" i], input[name*="first-name" i], input[name*="first_name" i]',
      ),
      value: fakeUser.first,
    },
    {
      title: "Last name",
      locator: page.locator(
        'input[name*="lastName" i], input[name*="last-name" i], input[name*="last_name" i]',
      ),
      value: fakeUser.last,
    },
    {
      title: "Phone",
      locator: page.locator(
        'input[type="tel" i], input[name*="phone" i], input[autocomplete="tel"]',
      ),
      value: fakeUser.phone,
    },
    {
      title: "Zip",
      locator: page.locator(
        'input[name*="zip" i], input[id*="zip" i], input[placeholder*="zip" i], input[autocomplete="postal-code"], input[name*="postal" i]',
      ),
      value: zip,
    },
  ];

  for (const { title, locator, value } of formText) {
    const field = locator.locator("visible=true").first();

    if (!(await field.count())) {
      console.log(`${title} not shown, skipping`);
      continue;
    }

    if (await field.inputValue()) {
      console.log(`${title} already filled, skipping`);
      continue;
    }

    if (!value) {
      console.log(`${title} has no value to fill, skipping`);
      continue;
    }

    await field.fill(value);
    console.log(`Filled ${title}`);
  }

  console.log("Form filled with basics");

  await checkIfExtraInfoNeededToFillOutForm(page);

  const termsAndConditionsCheckBox = page
    .locator(
      'input[type="checkbox"][name*="terms" i], input[type="checkbox"][name*="privacy" i], input[type="checkbox"][name*="consent" i]',
    )
    .first();

  const boxes = await termsAndConditionsCheckBox.all();

  try {
    await termsAndConditionsCheckBox.waitFor({
      state: "visible",
      timeout: 5000,
    });
    for (const box of boxes) {
      if (await box.isChecked()) continue;
      await box.dispatchEvent("click");
      if (await box.isChecked()) {
        console.log("Checked terms/privacy box");
      } else {
        console.log("Terms/privacy box did not check");
      }
    }
  } catch {
    console.log("There is no terms and conditions checkbox");
    return false;
  }

  return true;
}

async function isShown(locator, state = "visible", timeout = 3000) {
  try {
    await locator.first().waitFor({ state, timeout });
    return true;
  } catch {
    return false;
  }
}

async function clickSubmit(page) {
  const firstNameInput = page.locator(
    'input[name*="firstName" i], input[name*="first-name" i], input[name*="first_name" i]',
  );

  const submitBtn = page
    .getByRole("button", { name: /submit/i })
    .or(page.getByRole("link", { name: /submit/i }))
    .first();

  if (!(await isShown(submitBtn))) {
    console.log("No submit button available to click");
    return false;
  }

  console.log(
    "Checking if first name input of form still visible before submitting",
  );

  if (!(await isShown(firstNameInput))) {
    console.log("No not visible");
    return false;
  }
  console.log("Yes still visible");

  await submitBtn.click();

  console.log(
    "Submitting form; checking if first name input of form not visible",
  );

  if (await isShown(firstNameInput, "hidden", 5000)) {
    console.log("First name not visible, form submitted and invisible");
    return true;
  }

  console.log("First name still visible");
  return false;
}

async function thankYouSubmission(page) {
  const thanks = /thanks|thank you|received|submitted/i;
  const confirm = await page.getByText(thanks).first();
  await confirm.waitFor({ state: "visible", timeout: 1000 });
  console.log("Form successfully submitted!");
}

async function clickIfShows(locator, name, timeout = 5000) {
  const loc = locator.first();
  try {
    await loc.waitFor({ state: "visible", timeout });
  } catch {
    if (name === "Exploring a vehicle") {
      console.log("Can't find button to explore vehicles");
    }
    return false;
  }

  if (name === "Exploring a vehicle") {
    console.log("Grids / divs found to explore vehicles now clicking");
  }
  await loc.click();
  console.log(`Popup for: ${name} has been clicked / filled`);
}

async function rndmZipCookieLocationReq(page) {
  const dealershipZip = await getDealershipZip(page);

  console.log("Checking for Random Popups");

  const textLabels = /accept all|ok/i;
  const cookies =
    '[aria-label*="cookies" i], [aria-label*="onetrust" i], [aria-label*="one-trust" i], [aria-label*="policy" i], [button*="onetrust" i]';

  const zip =
    'input[name*="zip" i], input[id*="zip" i], input[placeholder*="zip" i], ' +
    'input[aria-label*="zip" i], input[autocomplete="postal-code"], ' +
    'input[name*="postal" i], input[placeholder*="postal" i]';

  const location =
    '[aria-label*="location" i], [class*="location-modal" i], [id*="location" i][role="dialog"], ' +
    '[class*="geo" i][role="dialog"], [aria-label*="store" i][role="dialog"]';

  const acceptBtn = page.getByRole("button", { name: textLabels });
  await clickIfShows(acceptBtn, "Accept button");

  const cookie = page.locator(cookies).first();
  await clickIfShows(cookie, "Cookies");

  const locat = page.locator(location).first();
  await clickIfShows(locat, "Location");

  const zipCode = page.locator(zip).first();
  try {
    await zipCode.waitFor({ state: "visible", timeout: 5000 });
  } catch {
    return false;
  }

  const filledZip = await zipCode.fill(dealershipZip);
  filledZip ? console.log("Zipcode filled") : null;
}

function sanitizeURL(inputURL) {
  return inputURL.startsWith("https://") || inputURL.startsWith("http://");
}

async function main() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  const rl = readline.createInterface({ input, output });
  console.log("Ready");
  const inputURL = await rl.question("Enter a dealership's URL: ");
  rl.close();

  let trimmedURL = inputURL.trim();

  if (!sanitizeURL(trimmedURL)) {
    console.log("Invalid URL");
    await browser.close();
    return;
  }

  try {
    await page.goto(`${trimmedURL}`, {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    console.log("Content loaded");

    await rndmZipCookieLocationReq(page);

    console.log("Waiting..");

    if (!(await findVehicleAttributes(page))) {
      console.log("Link to vehicles not found");
      return;
    }

    await page.waitForLoadState("domcontentloaded");

    if (!(await clickExplore(page))) {
      return;
    }

    if (!(await checkAvailability(page))) {
      console.log("Can't find button to request a quote");
      return;
    }

    if (!(await fillForm(page))) return;
    await clickSubmit(page);
    await thankYouSubmission(page);
  } catch (err) {
    console.log("Error!", err.message);
  }
}

main();
