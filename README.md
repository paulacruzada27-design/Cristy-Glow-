# CristyGlow Beauty
**Developer:** Paula Cristy

A responsive, girly pink-and-cream skincare and makeup shop with 129 branded individual products and 14 purchasable beauty sets, product categories, sales, vouchers, favorites, shopping bag, checkout, account creation, order tracking, verified-purchase reviews, admin controls, inventory and sales reports.

## Technology Used 
HTML, CSS, JavaScript, Node.js,
Docker, Git and Github

## Run with Docker 
docker build -t my-application . 

docker run -d -p 8080:80 --name 
my-container my-application

## Option A — Easy deployment (Netlify Drop / school demonstration)

1. Extract the ZIP.
2. Inside the project folder, locate the **public** folder.
3. Go to https://app.netlify.com/drop and sign in.
4. Drag and drop the **public** folder (not the outer folder).
5. Open the generated website URL.

The static demo works on Netlify or another static web host. It saves accounts, orders, reviews and admin changes in the current browser's local storage. These demo records are NOT shared with another browser, computer, or phone. Use fictional personal details and passwords only; this mode is not a secure real-world store.

Demo admin:
- Email: admin@cristyglow.com
- Password: admin123

Customers create their own demo account using the Create an account link. The demo catalog has clearly labeled example reviews. Actual customer reviews require a delivered order.

## Option B — Deploy the full online version (Netlify Functions + Netlify Blobs)

This mode is designed to share the records across different devices rather than relying on local storage.

1. Extract this full project. Upload its contents (public, netlify, package.json, package-lock.json, netlify.toml etc.) to a new GitHub repository. Do not upload the ZIP itself.
2. In Netlify, Add new project, Import an existing project, GitHub, then select that repository.
3. Netlify reads netlify.toml: the publish folder is public, functions directory is netlify/functions, and Node 22 is requested.
4. Before deploying, create the two environment variables in Netlify's project configuration (available to functions):
   - CRISTYGLOW_ADMIN_PASSWORD: a private strong password of 12+ characters, unique to the store.
   - CRISTYGLOW_SESSION_SECRET: a private random secret at least 32 characters; keep it out of GitHub. Generate on a trusted computer, e.g. node -e "console.log(require('crypto').randomBytes(32).toString('hex'))".
5. Deploy (or redeploy after changing variables). Netlify installs the dependency and packages the function.
6. Open the site URL, sign in as admin@cristyglow.com with the private password from step 4. The footer should show **Online store**, not Browser demo.
7. Test from a second browser: register a fictional customer, buy a product, update its order status as admin, refresh tracking from the customer browser and submit a verified review after delivery.

The first mutation creates the shared Netlify Blob named state in store cristyglow. It persists products, inventory, accounts, orders, vouchers, and reviews. There is no external SQL database to configure. This is a lightweight classroom-project backend, not a high-volume production database. Cloud deployment is not included: you must connect your own Netlify account and configure the above values. Do not collect real buyer information or use for real payments without deploying, testing, monitoring, and conducting a security/privacy review. The public online catalog begins with no fabricated reviews; the static demo has clearly identified sample reviews.

## Order tracking walkthrough

- A customer registers/signs in, adds product(s) to the bag, optionally enters voucher GLOW10 or PRETTY5, enters sample delivery details, and checks out using Cash on Delivery.
- Admin signs in, opens **Orders → View / update** and advances the next stage: Order placed → Preparing → Shipped → Out for delivery → Delivered. An optional tracking note can describe the latest location.
- Customer uses **Track order** to view the progress and dated tracking history. The Refresh tracking button requests the latest updates.
- Only delivered purchasers can submit one review per item per order. Admin can hide or restore reviews.
- Cancelling an unprepared order restores inventory. The order process does not dispatch a real courier, use GPS, or process payment.

## Local editing

Edit files in VS Code, NetBeans, or another editor. The website is built with HTML, CSS and JavaScript modules, not Java Swing. Run with a local server rather than opening index.html directly: in the folder run: python -m http.server 8000 --directory public, then visit http://localhost:8000.

- public/catalog.mjs – starter product data and vouchers
- public/styles.css – styling
- public/app.mjs – storefront and admin UI
- public/engine.mjs – order, stock, discount and review validation logic
- public/assets/ – 129 locally included branded product photos, illustrative fallback photos, and the CristyGlow campaign banner
- netlify/functions/store.mjs – online backend
- tests/engine.test.mjs – automated tests (npm test)
- public/api.mjs – live/demo mode adapter

The assortment uses real brand and product names familiar to Philippine skincare shoppers. It contains 129 individual items plus 14 CristyGlow-curated sets, including all 43 requested Cetaphil products (baby skincare included), four Brilliant Skin products, CeraVe, Vaseline, aloe vera moisturizer selections, and five makeup brands. The makeup sets are Everyday Makeup Set (Ever Bilena), Fresh Look Set (Careline), Glam Makeup Set (Vice Cosmetics), Soft Girl Makeup Set (BLK Cosmetics) and Natural Glow Set (Colourette). Every component of each set is also sold individually; inventory is shared and deductions are aggregated. These are curated demonstration bundles, not claims of an official brand offer. The Brilliant bundle uses the hydration line, not the rejuvenating facial toner identified in a 2020 Philippine FDA advisory. Prices, discounts and stock are illustrative; the site does not represent actual availability or authorization to sell. All 129 individual products have actual reference product images included locally; a clearly labeled illustrative fallback is used only if an image becomes unavailable. Each individual product detail includes its source link. Third-party brand names and product photos are for noncommercial classroom reference; confirm image permissions and retail authorization before public commercial use. Existing users/orders and verified reviews persist on upgrade; legacy fictional catalog items are archived. Version 2 branded catalog inventory and edits are retained and new listings added. The old fictional carts/favorites are separate from the branded catalog. Prices and sizes in this demo are sample values; verify against packaging before a commercial deployment. The initial delivery fee is ₱65 (free shipping for a product subtotal of at least ₱999). This is editable in the engine. Payment is only represented as cash on delivery. No courier API or payment gateway is connected.

## Run with Docker

Technologies: HTML, CSS, JavaScript, Node.js 22, Docker.

    docker build -t my-application .
    docker run -d -p 8080:80 -e CRISTYGLOW_ADMIN_PASSWORD="YOUR-PASSWORD" -v cristyglow-data:/data --name my-container my-application

Open http://localhost:8080 (or http://SERVER-IP:8080). The password needs 12 or more characters. Do not save your real password in this file.
