LibraryPro interface update for IIST Central Library

Extract this ZIP into your existing Library Management folder. The extracted public
and backend/public folders should merge into the matching folders in your project.
When prompted, replace the matching interface files. Keep the original project
folders, including the supplied videos and your database, in place.

Run start_librarypro.cmd using your usual setup and open http://localhost:8080.
The scroll-driven featured-book and shelf sequence leads to the existing
dashboard. The Dashboard link opens it immediately. Replay opening restarts
the animation and Library home opens the searchable collection.

The intro maps the confirmed Stripe Press reference to live LibraryPro catalog
data. The four framed scene backgrounds are from stripe.press/images/backgrounds.
Three.js and its license are included in js/vendor.

This update uses the catalog and shelf information from your current C++ server.
The original Windows launch scripts determine the project path and port.

Artwork
The built-in ImageGen tool created the reading-room image from a prompt for a
dim university reading room with an arched window, dark forest-green shadows,
and subtle warm oak tones. It is in images/reading-room.jpg in both public folders.
