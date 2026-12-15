
/*
 * FOUNTHW — PROPRIETARY SOFTWARE
 * Copyright (c) 2026 М. Бекзат.
 * All rights reserved.
 *
 * This software is protected by copyright law.
 *
 * Viewing and evaluation only.
 * Unauthorized copying, modification, redistribution,
 * deployment and commercial use are prohibited.
 *
 * Commercial use requires prior written permission.
 *
 * License: /LICENSE
 * Author: М. Бекзат
 */

(() => {
    const title = "FOUNTHW — PROPRIETARY SOFTWARE";

    console.log(
        `%c${title}`,
        "font-size: 18px; font-weight: bold; color: #d94e1f;"
    );

    console.log(
        "%cCopyright (c) 2026 М. Бекзат. All rights reserved.",
        "font-size: 13px; font-weight: bold;"
    );

    console.warn(
        "Unauthorized copying, modification, redistribution, deployment and commercial use are prohibited."
    );

    console.info(
        "Viewing and evaluation only. Commercial use requires prior written permission."
    );

    console.info("License: https://github.com/Beks1k/FountHW/blob/main/LICENSE");
})();
