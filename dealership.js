import { chromium } from "playwright";
import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

console.log("Loading..");

const fallbackZip = "60601";
let dealerZip = fallbackZip;

function oneOf(names) {
  return new RegExp(`^\\s*(${names.join("|")})\\s*$`, "i");
}

const vehicleStartsEndsWith = oneOf([
  "vehicles",
  "new vehicles",
  "all vehicles",
  "models",
  "all models",
  "new",
  "new inventory",
  "shop new",
  "search new",
]);

const navArea =
  'nav, header, [role="navigation"], [role="banner"], [id*="header" i], [class*="header" i], [id*="nav" i], [class*="nav" i], [class*="menu" i]';

const gridHoldingModels =
  '[data-context*="vehicle" i],[class*="vehicle-card" i], [class*="vehicle card" i], [class*="card vehicle" i], [class*="card-vehicle" i], [class*="inventory" i]';

const openCarPageAttributes = /explore|view details|shop|build|learn more/i;

function possibleVehicleLocators(page) {
  const nav = page.locator(navArea);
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
      .locator(navArea)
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

const newInventoryNames = oneOf([
  "new inventory",
  "all new inventory",
  "view new inventory",
  "shop new inventory",
  "search new inventory",
  "new vehicles",
  "all new vehicles",
  "view all new vehicles",
  "shop new vehicles",
  "search new",
]);

async function openNewInventory(page) {
  await page.waitForTimeout(1500);

  const links = await page
    .getByRole("link", { name: newInventoryNames })
    .locator("visible=true")
    .all();

  for (const link of links) {
    const href = await link.getAttribute("href");
    if (!href || href === "#") continue;

    const name = (await link.innerText()).trim();
    await link.click();
    await page.waitForLoadState("domcontentloaded");
    console.log(`Clicked "${name}", now on ${page.url()}`);
    return true;
  }

  console.log("No 'all new inventory' link showing");
  return false;
}

const carDetailsNames = oneOf([
  "details",
  "view details",
  "vehicle details",
  "more details",
  "see details",
]);

const platforms = [
  {
    name: "Dealer Inspire",
    htmlHas: "dealerinspire",
    carLink: '.vehicle-card a, a[href*="/inventory/" i]',
  },
  {
    name: "Team Velocity",
    htmlHas: "teamvelocity",
    carLink: 'a[href*="/viewdetails/new/" i]',
  },
  {
    name: "Dealer.com",
    htmlHas: "dealer.com",
    carLink: '.vehicle-card h2 a, .vehicle-card h3 a, a[href*="-new/" i]',
  },
];

async function detectPlatform(page) {
  const html = (await page.content()).toLowerCase();
  const platform = platforms.find((p) => html.includes(p.htmlHas));
  console.log(`Website platform: ${platform ? platform.name : "unknown"}`);
  return platform;
}

const modelTileSelector = "a.vehicle-box";

async function openFirstModelTile(page) {
  const tile = page.locator(modelTileSelector).locator("visible=true").first();

  if (!(await isShown(tile, "visible", 3000))) return false;

  const name = (await tile.innerText())
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  await tile.click();
  await page.waitForLoadState("domcontentloaded");
  console.log(`Clicked model tile "${name}", now on ${page.url()}`);
  return true;
}

async function goToNewInventory(page) {
  const newInventoryLink = page
    .locator(
      'a[href*="new-inventory" i], a[href*="inventory/new" i], a[href*="new-vehicles" i], a[href*="/search/new" i]',
    )
    .first();

  if (!(await newInventoryLink.count())) return false;

  const href = await newInventoryLink.getAttribute("href");
  await page.goto(new URL(href, page.url()).href, {
    waitUntil: "domcontentloaded",
  });
  console.log(`Went to new inventory: ${page.url()}`);
  return true;
}

async function openFirstCarDetails(page, platform) {
  let carLink = page
    .locator("a")
    .filter({ hasText: carDetailsNames })
    .locator("visible=true")
    .first();

  if (platform) {
    const platformLink = page
      .locator(platform.carLink)
      .locator("visible=true")
      .first();
    if (await platformLink.count()) carLink = platformLink;
  }

  if (!(await carLink.count())) return false;

  await carLink.click();
  await page.waitForLoadState("domcontentloaded");
  console.log(`Opened the first car, now on ${page.url()}`);
  return true;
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
    exploreButtonIn(page.locator(navArea)),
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

  try {
    await card.hover({ timeout: 5000 });
  } catch {
    console.log("Something is covering the vehicle cards, can't hover");
    return false;
  }
  const exploreOnHover = exploreButtonIn(card);
  if (await isShown(exploreOnHover, "visible", 2000)) {
    await exploreOnHover.click();
    console.log("Hovered card, clicked Explore");
    return true;
  }

  const urlBefore = page.url();
  try {
    await card.click({ timeout: 5000 });
  } catch {
    console.log("Something is covering the vehicle cards, can't click");
    return false;
  }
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

const quoteButtonNames = [
  "check availability",
  "confirm availability",
  "i'm interested",
  "im interested",
  "smartpath eprice",
  "ask about this vehicle",
  "get out the door price",
  "get today's best price",
  "get today's price",
  "request a quote",
  "request quote",
  "request an internet quote",
  "get a quote",
  "get a local price",
  "get eprice",
  "eprice",
  "e-price",
  "unlock",
  "contact dealer",
  "contact retailer",
];

async function findQuoteButton(page) {
  const clickable = page
    .locator(
      'a, button, [role="button"], input[type="button"], input[type="submit"]',
    )
    .locator("visible=true");

  for (const name of quoteButtonNames) {
    const matches = await clickable
      .filter({ hasText: new RegExp(`^\\s*${name}`, "i") })
      .all();
    for (const button of matches) {
      const text = (await button.innerText()).trim();
      if (text.length <= 40) return button;
    }
  }
  return null;
}

async function checkAvailability(page) {
  console.log("Looking for button/link to request a quote");

  for (let tries = 0; tries < 10; tries++) {
    const quoteButton = await findQuoteButton(page);
    if (quoteButton) {
      const name = (await quoteButton.innerText()).trim();
      console.log(`Clicking "${name}" to get a quote`);
      await quoteButton.click();
      return true;
    }
    await page.waitForTimeout(1000);
  }

  return false;
}

const zipBoxSelector =
  'input[name*="zip" i], input[id*="zip" i], input[placeholder*="zip" i], input[aria-label*="zip" i], input[autocomplete="postal-code"], input[name*="postal" i]';

async function canClick(locator) {
  try {
    await locator.click({ trial: true, timeout: 1000 });
    return true;
  } catch {
    return false;
  }
}

async function findZipPopupBox(page) {
  const zipInPopup = page
    .locator('[role="dialog"], [aria-modal="true"]')
    .locator(zipBoxSelector)
    .locator("visible=true")
    .first();
  if (await zipInPopup.count()) return zipInPopup;

  const emailBox = page
    .locator('input[type="email" i], input[name*="email" i]')
    .locator("visible=true")
    .first();
  const formIsCovered = (await emailBox.count()) && !(await canClick(emailBox));
  if (!formIsCovered) return null;

  const zipBoxes = await page
    .locator(zipBoxSelector)
    .locator("visible=true")
    .all();
  for (const zipBox of zipBoxes) {
    if (await canClick(zipBox)) return zipBox;
  }
  return null;
}

async function zipCodePopup(page) {
  console.log("Checking for a zip code pop up");

  for (let tries = 0; tries < 5; tries++) {
    const zipBox = await findZipPopupBox(page);

    if (zipBox) {
      await zipBox.fill(dealerZip);
      await zipBox.press("Enter");
      console.log(`Zip code pop up filled with ${dealerZip}`);
      await page.waitForTimeout(1500);
      return true;
    }

    await page.waitForTimeout(1000);
  }

  console.log("No zip code pop up");
  return false;
}

async function getDealershipZip(page) {
  console.log("Looking for zip code");
  const text = await page.locator("body").innerText();
  const match = text.match(/\b[A-Z]{2},?\s+(\d{5})\b/);

  if (!match) {
    console.log("No zip code found at this site");
    return null;
  }

  console.log(`Zip is: ${match[1]}`);
  return match[1];
}

async function pickFirstOption(select) {
  const options = await select.locator("option").all();
  for (const option of options) {
    const value = await option.getAttribute("value");
    const text = (await option.textContent()).trim();
    if (!value || /^(select|choose|please)/i.test(text)) continue;
    await select.selectOption(value, { force: true });
    return text;
  }
  return null;
}

async function checkIfExtraInfoNeededToFillOutForm(page, scope) {
  console.log(
    "Checking if extra is needed such as vehicle, model, trim, retailer",
  );

  for (let tries = 0; tries < 8; tries++) {
    const dropdowns = await scope.locator("select").all();
    let picked = null;
    let stillEmpty = 0;

    for (const dropdown of dropdowns) {
      if (await dropdown.inputValue()) continue;
      if (await dropdown.isDisabled()) {
        stillEmpty++;
        continue;
      }
      picked = await pickFirstOption(dropdown);
      if (picked) break;
      stillEmpty++;
    }

    if (picked) {
      console.log(`Picked "${picked}"`);
      await page.waitForTimeout(1000);
    } else if (stillEmpty) {
      await page.waitForTimeout(1000);
    } else {
      return;
    }
  }
}

function textBoxLabeled(scope, label) {
  return scope
    .getByLabel(label)
    .and(
      scope.locator(
        'input:not([type="checkbox"]):not([type="radio"]), textarea',
      ),
    );
}

async function findQuoteForm(page) {
  const emailBox = page.locator(
    'input[type="email" i], input[name*="email" i]',
  );

  const form = page
    .locator("form")
    .filter({ has: emailBox })
    .locator("visible=true")
    .last();
  if (await form.count()) return form;

  const popup = page
    .locator(
      '[role="dialog"], [aria-modal="true"], dialog[open], [class*="modal" i]',
    )
    .filter({ has: emailBox })
    .locator("visible=true")
    .last();
  if (await popup.count()) return popup;

  return page;
}

async function fillForm(page) {
  const formField = page
    .locator(
      'input[type="email" i], input[name*="email" i], input[name*="first" i], input[id*="first" i], input[autocomplete="given-name"], input[type="tel" i]',
    )
    .locator("visible=true");

  if (!(await isShown(formField, "visible", 10000))) {
    console.log("Can't find form to fill out");
    return false;
  }

  const fakeUser = {
    first: "Test",
    last: "Lead",
    phone: "8476543210",
    email: "test@gmail.com",
  };

  const scope = await findQuoteForm(page);
  if (scope !== page)
    console.log("Found the quote form, filling only inside it");

  const formText = [
    {
      title: "Email",
      locator: scope
        .locator(
          'input[type="email" i], input[name*="email" i], input[id*="email" i], input[autocomplete="email"]',
        )
        .or(textBoxLabeled(scope, /email/i)),
      value: fakeUser.email,
    },
    {
      title: "First name",
      locator: scope
        .locator(
          'input[name*="first" i], input[id*="first" i], input[name*="fname" i], input[autocomplete="given-name"], input[placeholder*="first" i], input[aria-label*="first" i]',
        )
        .or(textBoxLabeled(scope, /first name/i)),
      value: fakeUser.first,
    },
    {
      title: "Last name",
      locator: scope
        .locator(
          'input[name*="last" i], input[id*="last" i], input[name*="lname" i], input[autocomplete="family-name"], input[placeholder*="last" i], input[aria-label*="last" i]',
        )
        .or(textBoxLabeled(scope, /last name/i)),
      value: fakeUser.last,
    },
    {
      title: "Phone",
      locator: scope
        .locator(
          'input[type="tel" i], input[name*="phone" i], input[id*="phone" i], input[autocomplete="tel"], input[placeholder*="phone" i]',
        )
        .or(textBoxLabeled(scope, /phone/i)),
      value: fakeUser.phone,
    },
    {
      title: "Zip",
      locator: scope
        .locator(
          'input[name*="zip" i], input[id*="zip" i], input[placeholder*="zip" i], input[autocomplete="postal-code"], input[name*="postal" i]',
        )
        .or(textBoxLabeled(scope, /zip/i)),
      value: dealerZip,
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

    await field.fill(value);
    console.log(`Filled ${title}`);
  }

  console.log("Form filled with basics");

  await checkIfExtraInfoNeededToFillOutForm(page, scope);

  const consentText = /agree|consent|terms|privacy|contacted|opt.?in/i;
  const allBoxes = await scope.locator('input[type="checkbox"]').all();
  let consentBoxes = 0;

  for (const box of allBoxes) {
    const { nameAndId, nearbyText } = await box.evaluate((el) => {
      const container = el.closest("label")?.parentElement || el.parentElement;
      return {
        nameAndId: `${el.name} ${el.id}`,
        nearbyText: container ? container.innerText : "",
      };
    });

    if (!consentText.test(nameAndId) && !consentText.test(nearbyText)) continue;
    consentBoxes++;

    if (await box.isChecked()) continue;
    await box.dispatchEvent("click");
    if (await box.isChecked()) {
      console.log("Checked consent box");
    } else {
      console.log("Consent box did not check");
    }
  }

  if (!consentBoxes) {
    console.log("There is no terms and conditions checkbox");
  }

  return true;
}

async function isShown(locator, state = "visible", timeout = 3000) {
  try {
    await locator.locator("visible=true").first().waitFor({ state, timeout });
    return true;
  } catch {
    return false;
  }
}

const submitButtonNames = oneOf([
  "submit",
  "submit request",
  "submit form",
  "send",
  "send message",
  "send request",
  "get my price",
  "get price",
  "get eprice",
  "get e-price",
  "check availability",
  "confirm availability",
  "request info",
  "request information",
  "request quote",
  "request a quote",
  "i'm interested",
  "continue",
  "reveal",
  "reveal price",
  "reveal my price",
  "reveal eprice",
  "reveal e-price",
  "reveal offer",
  "reveal my offer",
  "reveal savings",
]);

function findSubmitButton(area) {
  return area
    .getByRole("button", { name: submitButtonNames })
    .or(area.locator("button").filter({ hasText: submitButtonNames }))
    .or(area.locator('button[type="submit"], input[type="submit"]'))
    .locator("visible=true")
    .first();
}

async function clickSubmit(page) {
  const scope = await findQuoteForm(page);
  const emailBox = scope
    .locator('input[type="email" i], input[name*="email" i]')
    .locator("visible=true")
    .first();

  const popups = await page
    .locator(
      '[role="dialog"], [aria-modal="true"], [class*="modal" i]:not(body)',
    )
    .filter({ has: scope })
    .all();

  let area = scope;
  let submitBtn = findSubmitButton(scope);

  for (const popup of popups.reverse()) {
    if (await submitBtn.count()) break;
    area = popup;
    submitBtn = findSubmitButton(popup);
  }

  if (!(await submitBtn.count())) {
    console.log("No submit button available to click");
    return false;
  }

  const name = (await submitBtn.innerText().catch(() => "")).trim() || "submit";
  console.log(`Clicking "${name}" to submit the form`);
  await submitBtn.click();

  await clickCheckAvailabilityAfterSubmit(area);

  if (await isShown(emailBox, "hidden", 10000)) {
    console.log("Form went away, it was submitted");
    return true;
  }

  console.log("Form is still showing after clicking submit");
  return false;
}

async function clickCheckAvailabilityAfterSubmit(area) {
  const checkBtn = area
    .getByRole("button", { name: /check availability|confirm availability/i })
    .or(
      area.getByRole("link", {
        name: /check availability|confirm availability/i,
      }),
    );

  if (!(await isShown(checkBtn, "visible", 3000))) {
    return false;
  }

  const button = checkBtn.locator("visible=true").first();
  const name =
    (await button.innerText().catch(() => "")).trim() || "Check Availability";
  console.log(`Clicking "${name}" after submitting`);
  await button.click();
  return true;
}

async function thankYouSubmission(page) {
  const thanks = page.getByText(/thanks|thank you|received|submitted/i);
  if (await isShown(thanks, "visible", 10000)) {
    console.log("Form successfully submitted!");
    return true;
  }
  console.log("No thank you message found");
  return false;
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

const acceptButtonNames = oneOf([
  "ok",
  "okay",
  "got it",
  "ok, got it",
  "accept",
  "accept all",
  "accept cookies",
  "accept all cookies",
  "allow all",
  "allow all cookies",
  "i accept",
  "i agree",
  "agree",
  "close cookie banner",
]);

const closeButtonNames = oneOf([
  "close",
  "dismiss",
  "no thanks",
  "not now",
  "×",
]);

async function clickEach(locator, label) {
  let clicked = 0;
  for (const button of await locator.locator("visible=true").all()) {
    const name = (await button.innerText().catch(() => "")).trim() || label;
    await button
      .click({ timeout: 2000 })
      .catch(() => button.dispatchEvent("click", {}, { timeout: 2000 }))
      .catch(() => {});
    console.log(`Dismissed ${label} ("${name}")`);
    clicked++;
  }
  return clicked;
}

async function dismissBanners(page) {
  const acceptButtons = page
    .getByRole("button", { name: acceptButtonNames })
    .or(page.getByRole("link", { name: acceptButtonNames }));
  let clicked = await clickEach(acceptButtons, "cookie banner");

  const formIsOpen = await page
    .locator('input[type="email" i], input[name*="email" i]')
    .locator("visible=true")
    .count();

  if (!formIsOpen) {
    const closeButtons = page.getByRole("button", { name: closeButtonNames });
    clicked += await clickEach(closeButtons, "pop up");
  }

  return clicked > 0;
}

const pagesWithBannerHandler = new WeakSet();

async function rndmZipCookieLocationReq(page) {
  console.log(
    "Checking for Random Popups that are required to click/select to move on",
  );

  if (!pagesWithBannerHandler.has(page)) {
    pagesWithBannerHandler.add(page);
    await page.addLocatorHandler(
      page
        .locator(
          '[role="dialog"], [aria-modal="true"], dialog[open], [class*="cookie" i], [id*="cookie" i], [class*="consent" i], [id*="consent" i], [class*="modal" i], [class*="popup" i], [id*="onetrust" i]',
        )
        .locator("visible=true")
        .first(),
      async () => {
        await dismissBanners(page);
      },
      { noWaitAfter: true },
    );
  }

  const end = Date.now() + 4000;
  while (Date.now() < end) {
    await dismissBanners(page);
    await page.waitForTimeout(1000);
  }
}

async function isBlocked(page) {
  for (let tries = 0; tries < 15; tries++) {
    const title = await page.title();
    if (!/just a moment|attention required|access denied/i.test(title)) {
      return false;
    }
    await page.waitForTimeout(1000);
  }
  console.log(`Blocked: this site is blocking automated browsers`);
  return true;
}

function sanitizeURL(inputURL) {
  return inputURL.startsWith("https://") || inputURL.startsWith("http://");
}

async function main() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });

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

    if (await isBlocked(page)) return;

    await rndmZipCookieLocationReq(page);

    await zipCodePopup(page);

    const platform = await detectPlatform(page);

    dealerZip = (await getDealershipZip(page)) || fallbackZip;

    console.log("Waiting..");

    if (!(await goToNewInventory(page))) {
      if (!(await findVehicleAttributes(page))) {
        console.log("Link to vehicles not found");
        return;
      }
      await page.waitForTimeout(3000);
      await openNewInventory(page);
    }

    if (await isBlocked(page)) return;

    await rndmZipCookieLocationReq(page);

    await openFirstModelTile(page);

    let quoteClicked = await checkAvailability(page);

    if (!quoteClicked) {
      if (await openFirstCarDetails(page, platform)) {
        console.log("Looking for a quote button on the car's page");
      } else if (!(await clickExplore(page))) {
        console.log(
          "No vehicle to explore, looking for a quote button here instead",
        );
      }
      await rndmZipCookieLocationReq(page);
      quoteClicked = await checkAvailability(page);
    }

    if (!quoteClicked) {
      console.log("Can't find button to request a quote");
      return;
    }

    if (!(await fillForm(page))) return;
    if (!(await clickSubmit(page))) return;
    await thankYouSubmission(page);
  } catch (err) {
    console.log("Error!", err.message);
  }
}

main();
