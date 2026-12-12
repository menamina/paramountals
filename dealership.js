import { chromium } from "playwright";
import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

console.log("Loading..");

const vehicleStartsEndsWith = /vehicles/i;

const gridHoldingModels =
  '[class*="vehicle-card" i], [class*="vehicle card" i], [class*="card vehicle" i], [class*="card-vehicle" i]';

const openCarPageAttributes = /explore|view details|shop|build/i;

function possibleVehicleLocators(page) {
  return [
    page.getByRole("link", { name: vehicleStartsEndsWith }),
    page.getByRole("button", { name: vehicleStartsEndsWith }),
    page.getByRole("menuitem", { name: vehicleStartsEndsWith }),
  ];
}

async function findVehicleAttributes(page) {
  console.log("Looking for the word Vehicle in nav");
  await page.locator("nav, header").locator("visible=true").first();
  console.log("Await for nav/header done");

  let count = 0;

  for (const loc of possibleVehicleLocators(page)) {
    if (loc.locator("visible=true").first()) {
      await loc.first().click();
      console.log("Found link titled Vehicles and clicked");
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

function openCarButton(text) {
  return text
    .getByRole("link", { name: openCarPageAttributes })
    .or(text.getByRole("button", { name: openCarPageAttributes }))
    .first();
}

async function checkCards(page) {
  const cards = page.locator(gridHoldingModels);
  await cards.first().waitFor();
}

async function clickExplore(page) {
  const card = page
    .locator(gridHoldingModels)
    .filter({ has: openCarButton(page) })
    .first();

  if (!(await card.count())) return false;
  await openCarButton(card).click();
  return true;
}

const requestQuote =
  /request a quote|request quote|check availability|get a local price/i;

async function checkAvailability(page) {
  const quoteHere =
    page.getRoleBy("link", { name: requestQuote }) ||
    page.getRoleBy("button", { name: requestQuote });
  if (quoteHere) {
    await quoteHere.first().click();
    console.log("Clicking to request a quote");
    return true;
  }
  return false;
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
  const fakeUser = {
    first: "Test",
    last: "Lead",
    phone: "847-654-3210",
    email: "test@gmail.com",
  };

  const zip = await page.locator(
    '[className*="zipcode" i], [className*="zip code" i], [className*="zip" i], [data-geo-fail="location" i]',
  );

  const termsAndConditionsCheckBox = await page.locator(
    ['input[type="checkbox" i '],
    ['input[name*="terms" i'],
    ["input[name*=privacy] i"],
  );

  const formText = [
    {
      locator: page.locator('input[type="email" i], input[name*="email" i]'),
      value: fakeUser.email,
    },
    {
      locator: page.locator(
        'input[name*="firstName" i], input[name*="first-name" i], input[name*="first_name" i],',
      ),
      value: fakeUser.first,
    },
    {
      locator: page.locator(
        'input[name*="lastName" i], input[name*="last-name" i], input[name*="last_name" i],',
      ),
      value: fakeUser.last,
    },
    {
      locator: page.locator(
        'input[type="tel" i], input[name*="phone" i], input[autocomplete="tel"]',
      ),
      value: fakeUser.phone,
    },
    {
      locator: page.locator(
        '[className*="zipcode" i], [className*="zip code" i], [className*="zip" i], [data-geo-fail="location" i]',
      ),
      value: zip,
    },
  ];

  for (const { locator, value } of formText) {
    if (await locator.first().isVisible()) {
      const filled = await field.inputValue();
      if (filled) {
        continue;
      } else {
        await field.fill(value);
      }
    }
    continue;
  }

  console.log("Form filled with basics");

  checkIfExtraInfoNeededToFillOutForm(page);

  if (await termsAndConditionsCheckBox.first().isVisible()) {
    await termsAndConditionsCheckBox.click();
    console.log("clicking terms and conditions");
  }
}

async function clickSubmit(page) {
  const firstNameInput = await page.locator(
    'input[name*="firstName" i], input[name*="first-name" i], input[name*="first_name" i],',
  );

  const submitBtn =
    page.getByRole("link", { name: "submit", i }) ||
    page.getByRole("button", { name: "submit", i });

  if (submitBtn) {
    console.log(
      "Checking if first name input of form still visible before submitting",
    );

    const visibleFirstName = firstNameInput
      .first()
      .waitFor({ state: "visible", timeout: 1000 });

    if (visibleFirstName) {
      console.log("Yes still visible");
    } else {
      console.log("No not visible");
      return;
    }

    await submitBtn.first().click();

    console.log(
      "Submitting form; checking if first name input of form not visible",
    );

    const notVisibleFirstName = firstNameInput
      .first()
      .waitFor({ state: "ivisible", timeout: 1000 });

    if (notVisibleFirstName) {
      console.log("First name not visible, form submitted and invisible");
    } else {
      console.log("First name still visible");
      return;
    }

    return;
  } else {
    console.log("No submit button available to click");
    return;
  }
}

async function thankYouSubmission(page) {
  const thanks = /thanks|thank you|received|submitted/i;
  const confirm = await page.getByText(thanks).first();
  await confirm.waitFor({ state: "visible", timeout: 1000 });
  console.log("Form successfully submitted!");
}

function rndmZipCookieLocationReq() {
  const textLabels = /accept all/i;
  const cookies =
    '[aria-label*="cookies" i], [aria-label*="onetrust" i], [aria-label*="one-trust" i], [aria-label*="policy" i], [class*="card vehicle" i]';
}

function sanitizeURL(inputURL) {
  return inputURL.startsWith("https://") || inputURL.startsWith("http://");
}

async function main() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  // const rl = readline.createInterface({ input, output });
  // console.log("Ready");
  // const inputURL = await rl.question("Enter a dealership's URL: ");
  // rl.close();

  // let trimmedURL = inputURL.trim();

  // if (!sanitizeURL(trimmedURL)) {
  //   console.log("Invalid URL");
  //   await browser.close();
  //   return;
  // }

  try {
    await page.goto("https://www.subaru.com/index.html", {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    if (!(await findVehicleAttributes(page))) {
      console.log("Link to vehicles not found");
      return;
    }

    await page.waitForLoadState("domcontentloaded");
    await checkCards(page);

    if (!(await clickExplore(page))) {
      console.log("No card with explore/view details/shop found");
      return;
    }

    if (!(await checkAvailability(page))) {
      console.log("Can't find a link to request a quote");
      return;
    }

    fillForm(page);
    clickSubmit(page);
    thankYouSubmission(page);
  } catch (err) {
    console.log("Error!", err.message);
  }
}

main();
