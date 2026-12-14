## Requirements

- Node.js 18+

## Setup

Install Playwright and its Chromium browser:

```bash
npm install playwright
npx playwright install chromium
```

## Run

```bash
node dealership.js
```

Enter a dealership's URL when prompted.
Headed browser appears; move terminal to watch logs printed alongside broswer.
CTRL+C to terminate; Must rerun program on each site.

## Sites I tested

# https://www.vwoaklawn.com/

# https://www.mcgrathcitymazda.com/

# https://www.hondacitychicago.com/

# https://www.nissanchicago.com/

# https://www.toyotaoflincolnpark.com/

# https://www.castlevwdownersgrove.com/

# https://www.ahford.com/

# https://www.castlesubarumchenry.com/

## What happened

Playwright opens a headed browser and in the CLI the program
is telling you what is happening. Is there any errors, is it looking
for a certain link, did it find what it was looking for, etc.

## Blockers

1.: One blocker that I ran into in this project that I did not take into account were random popups and how they differ site to site. There are many edge cases for popups: some sites want you to accept cookies and or access your geolocation through the Playwright browswer. Some sites with the Playwright broswer wanted immediate access to a zip code as well.

- To fix this my solution was to create a function that checked for all these things to be checked or clicked to proceed with the script. I had to get precise in what exactly I was looking for, for example: I was not only looking for the cookies/privacy banner to pop up and click it I had to actually click the button INSIDE the banner where the actual button one.

2: The next blocker I did not take into account when visiting more than 3 sites is that every dealership site is different in the way they use their navigation element. My initial way of clicking on the "Vehicles" link in the nav and then exploring vehicles assumed that when that link was clicked, at that moment some text such as "explore or build" would be immediately there with the images of car models. However, for some sites this is not the case. Some sites have you hover over a car's image in the nav after clicking the vehicles link and THEN click explore or build or some sites wanted you to click a model before you could explore/request a quote.

- The solution I came up with was to implement a function like "clickexplore" on line 64 to check 3 cases: If the explore/build is already available in the drop down click it, if not check if it needs to be hovered and if so then hover the element and then click the link inside, if not then click the card first then explore.

3: Another blocker I had was that many different sites used elements/labels/text that differed from each other slightly but that really mattered. So I really dug through a few sites expecting the html to see what labels and text they were using for items that my tool was looking for. And even then there was text on certain sites that still differed.

- My fix to this was to broaden as much as I possibly could the elements that I was looking for. One example I can give is searching for the zipcode, I had to extend my search to include postal code as well.

## How I checked results

- I checked results by running the tool on hardcoded sites after each fix and also adding more console logs not just for myself but also for whoever runs the tool because it can be confusing to know if it is still running or where/why something failed in the smaller helper functions. After a failure happening on one site vs another I checked the html to see what was actually going on from site to site because again each site may vary even slightly. For example some forms had he button outside of the form I was currently in/looking at rather than the button inside the form.
