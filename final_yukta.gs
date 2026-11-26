const ResortsAllTabsMIS = (function () {

  /* ---------------- Config ---------------- */

  const CFG = {
    CHANNEL_ID: "C070WETDX46",
    SPREADSHEET_ID: "1Zl3CDtfs1-zkFoGpy4szzKxQ5aF7okSHOxcu2HR63qE",
    RANGE: "A1:K28",
    MIS_PREFIX: "Resorts & Residences MIS for ",
    MIS_SUFFIX: " - F&B and Experiences",

    // STRICT ALLOWLIST: ONLY THESE 26 TABS
    REQUIRED_TABS: [
      "Overall F&B and Events Dashboard",
      "Dreamation F&B and Events Dashboard",
      "Fernwood Resort F&B and Events Dashboard",
      "Sirmour F&B and Events Dashboard",
      "Sova_Ujjain F&B and Events Dashboard",
      "Sova_Tejomay F&B and Events Dashboard",
      "Vaana by the Sea F&B and Events Dashboard",
      "Vaana Pawna F&B and Events Dashboard",
      "Vaana Evara F&B and Events Dashboard",
      "Vaana Chandigarh F&B and Events Dashboard",
      "DLF F&B and Events Dashboard",
      "Pandavas F&B and Events Dashboard",
      "La_Foret F&B and Events Dashboard",
      "Kuhu_Rista F&B and Events Dashboard",
      "JP_Resort F&B and Events Dashboard",
      "Gram's F&B and Events Dashboard",
      "Gk F&B and Events Dashboard",
      "Encore_Suites F&B and Events Dashboard",
      "Crescent_Palms F&B and Events Dashboard",
      "Baner F&B and Events Dashboard",
      "Aranyam F&B and Events Dashboard",
      "Moet Palms F&B and Events Dashboard",
      "Rivanta F&B and Events Dashboard",
      "Vee Resort F&B and Events Dashboard",
      "Tatvam F&B and Events Dashboard",
      "Sova Nivassa F&B and Events Dashboard"
    ]
  };

  /* ---------------- Utilities ---------------- */

  function normalizeName(name) {
    return String(name)
      .replace(/\u00A0/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  }

  /* ---------------- Main ---------------- */

  function run() {
    const tz = Session.getScriptTimeZone();
    const formatDate = Utilities.formatDate(new Date(), tz, "dd-MMM-yyyy");
    const threadTitle = CFG.MIS_PREFIX + formatDate + CFG.MIS_SUFFIX;

    const ss = SpreadsheetApp.openById(CFG.SPREADSHEET_ID);
    const sheetMap = new Map();

    // Map tabs for lookup only; never iterate over this map to post.
    ss.getSheets().forEach(sheet => {
      sheetMap.set(normalizeName(sheet.getName()), sheet);
    });

    // Select ONLY the 26 approved tabs, in the requested order.
    const selectedSheets = [];
    const missingTabs = [];

    CFG.REQUIRED_TABS.forEach(requiredName => {
      const sheet = sheetMap.get(normalizeName(requiredName));
      if (sheet) {
        selectedSheets.push(sheet);
      } else {
        missingTabs.push(requiredName);
      }
    });

    const problems = [];
    let success = 0;

    Logger.log("========== RESORTS MIS START ==========");
    Logger.log("Approved tabs: " + CFG.REQUIRED_TABS.length);
    Logger.log("Matched tabs: " + selectedSheets.length);
    Logger.log("Export range: " + CFG.RANGE);

    if (missingTabs.length > 0) {
      Logger.log("MISSING TABS: " + missingTabs.join(", "));
      missingTabs.forEach(name => problems.push("MISSING: " + name));
    }

    if (selectedSheets.length === 0) {
      throw new Error("None of the 26 approved tabs were found.");
    }

    // Always create a NEW parent thread; do not reuse old threads.
    const thread = postSlack(CFG.CHANNEL_ID, threadTitle, null);
    if (!thread) {
      throw new Error("Failed to create a new Slack parent thread.");
    }

    Logger.log("New Slack parent thread created: " + threadTitle);

    // Process only selectedSheets, which came from REQUIRED_TABS.
    selectedSheets.forEach((sheet, index) => {
      if (index > 0) Utilities.sleep(2000);

      const tabName = sheet.getName();

      try {
        let posted = false;

        // Use the actual A1 cell value as Slack caption and image title.
        const misHeader = sheet.getRange("A1").getDisplayValue().trim();
        if (!misHeader) {
          throw new Error("A1 header is blank for tab: " + tabName);
        }

        Logger.log("Processing: " + tabName + " | A1 header: " + misHeader);

        // Retry twice.
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            if (attempt > 1) Utilities.sleep(5000);
            SpreadsheetApp.flush();

            // Export A1:K28, including the A1 header.
            const img = convertpdf2image(
              sheet.getSheetId(),
              CFG.RANGE,
              tabName,
              false
            );

            if (!img || !img.image_base64) {
              throw new Error("Image conversion failed.");
            }

            // Caption/title comes from this tab's A1, not its tab name.
            posted = postInSlackThread(
              CFG.CHANNEL_ID,
              misHeader,
              img,
              thread
            );

            if (posted === true) break;
            throw new Error("Slack image upload failed.");
          } catch (e) {
            Logger.log("Attempt " + attempt + " failed for " + tabName + ": " + e);
          }
        }

        if (posted) {
          success++;
          Logger.log("POSTED: " + tabName + " | Caption: " + misHeader);
        } else {
          problems.push(tabName);
          Logger.log("FAILED: " + tabName);
          postSlack(
            CFG.CHANNEL_ID,
            "⚠️ Failed to post MIS for approved tab: " + tabName,
            thread
          );
        }
      } catch (e) {
        problems.push(tabName);
        Logger.log("ERROR " + tabName + ": " + e);
      }
    });

    Logger.log("========== RESORTS MIS SUMMARY ==========");
    Logger.log("Channel: " + CFG.CHANNEL_ID);
    Logger.log("Thread: " + threadTitle);
    Logger.log("Export range: " + CFG.RANGE);
    Logger.log("Approved tabs: " + CFG.REQUIRED_TABS.length);
    Logger.log("Matched tabs: " + selectedSheets.length);
    Logger.log("Successfully posted: " + success);
    Logger.log("Failed / Missing: " + problems.length);

    if (problems.length > 0) {
      Logger.log("Failed tabs: " + problems.join(", "));
      throw new Error("Failed or missing tabs: " + problems.join(", "));
    }

    Logger.log("SUCCESS: All approved MIS tabs posted.");
    return true;
  }

  /* ---------------- Slack Helpers ---------------- */

  function isValidThreadTs(ts) {
    return typeof ts === "string" && /^\d{10}\.\d{6}$/.test(ts);
  }

  function getSlackToken() {
    const raw = PropertiesService
      .getScriptProperties()
      .getProperty("SLACK_BOT_TOKEN");

    if (!raw) throw new Error("SLACK_BOT_TOKEN is missing.");
    return raw.replace(/\s+/g, "");
  }

  function postSlack(channel, text, threadTs) {
    const payload = {
      channel: channel,
      text: text
    };

    if (isValidThreadTs(threadTs)) {
      payload.thread_ts = threadTs;
    }

    const response = UrlFetchApp.fetch(
      "https://slack.com/api/chat.postMessage",
      {
        method: "post",
        contentType: "application/json; charset=utf-8",
        headers: {
          Authorization: "Bearer " + getSlackToken()
        },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      }
    );

    const json = JSON.parse(response.getContentText());
    if (!json.ok) {
      Logger.log(json);
      return null;
    }
    return json.ts;
  }

  function postInSlackThread(channel, text, img, threadTs) {
    const token = getSlackToken();
    const imageBytes = Utilities.base64Decode(img.image_base64);

    // Step 1: Get Slack upload URL.
    const step1 = UrlFetchApp.fetch(
      "https://slack.com/api/files.getUploadURLExternal",
      {
        method: "post",
        headers: {
          Authorization: "Bearer " + token
        },
        payload: {
          filename: "MIS.png",
          length: imageBytes.length.toString()
        },
        muteHttpExceptions: true
      }
    );

    const uploadData = JSON.parse(step1.getContentText());
    if (!uploadData.ok) {
      Logger.log(uploadData);
      return false;
    }

    // Step 2: Upload image bytes.
    const step2 = UrlFetchApp.fetch(
      uploadData.upload_url,
      {
        method: "post",
        contentType: "application/octet-stream",
        payload: imageBytes,
        muteHttpExceptions: true
      }
    );

    if (step2.getResponseCode() !== 200) {
      Logger.log(step2.getContentText());
      return false;
    }

    // Step 3: Complete upload in the parent thread.
    // Slack caption and file title both use the source tab's A1 value.
    const step3 = UrlFetchApp.fetch(
      "https://slack.com/api/files.completeUploadExternal",
      {
        method: "post",
        contentType: "application/json; charset=utf-8",
        headers: {
          Authorization: "Bearer " + token
        },
        payload: JSON.stringify({
          files: [{
            id: uploadData.file_id,
            title: text
          }],
          channel_id: channel,
          thread_ts: threadTs,
          initial_comment: text
        }),
        muteHttpExceptions: true
      }
    );

    const finalRes = JSON.parse(step3.getContentText());
    Logger.log(finalRes);
    return finalRes.ok === true;
  }

  /* ---------------- Image Conversion ---------------- */

  function convertpdf2image(sheetGid, rangeA1, fileName, portrait) {
    const baseUrl =
      "https://docs.google.com/spreadsheets/d/" +
      CFG.SPREADSHEET_ID +
      "/export";

    const params = {
      format: "pdf",
      size: "A4",
      portrait: portrait === true,
      scale: 4,
      gridlines: false,
      printtitle: false,
      pagenumbers: false,
      gid: sheetGid,
      range: rangeA1
    };

    const query = Object.keys(params)
      .map(k => `${k}=${encodeURIComponent(params[k])}`)
      .join("&");

    const response = UrlFetchApp.fetch(
      `${baseUrl}?${query}`,
      {
        headers: {
          Authorization: "Bearer " + ScriptApp.getOAuthToken()
        },
        muteHttpExceptions: true
      }
    );

    if (response.getResponseCode() !== 200) {
      throw new Error(
        "PDF export failed for " + fileName + ": " + response.getContentText()
      );
    }

    const base64Data = Utilities.base64Encode(
      response.getBlob().setName(fileName + ".pdf").getBytes()
    );

    const vercelToken = PropertiesService
      .getScriptProperties()
      .getProperty("VERCEL_API_KEY");

    if (!vercelToken) throw new Error("VERCEL_API_KEY is missing.");

    const vercelResponse = UrlFetchApp.fetch(
      "https://slack-pdf2png.vercel.app/api",
      {
        method: "post",
        contentType: "application/json",
        headers: {
          "x-api-key": vercelToken.trim()
        },
        payload: JSON.stringify({
          pdf_base64: base64Data
        }),
        muteHttpExceptions: true
      }
    );

    Logger.log("Vercel status: " + vercelResponse.getResponseCode());

    if (vercelResponse.getResponseCode() !== 200) {
      throw new Error(
        "Image conversion API failed: " + vercelResponse.getContentText()
      );
    }

    return JSON.parse(vercelResponse.getContentText());
  }

  return { run };

})();

/* ---------------- Entry Point ---------------- */

function slackAllTabsMIS() {
  return ResortsAllTabsMIS.run();
}
