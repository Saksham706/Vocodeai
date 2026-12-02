<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="2.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes" />
  <xsl:template match="/">
    <html lang="en">
      <head>
        <title>VocodeAI — XML Sitemap</title>
        <meta name="robots" content="noindex, follow" />
        <style>
          body {
            margin: 0;
            padding: 40px 20px;
            background: #020b08;
            color: #e5e7eb;
            font-family: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
          }
          .wrap {
            max-width: 820px;
            margin: 0 auto;
          }
          h1 {
            margin: 0 0 8px;
            font-size: 26px;
            color: #ffffff;
          }
          p {
            margin: 0 0 24px;
            color: #9ca3af;
            font-size: 14px;
          }
          .badge {
            display: inline-block;
            padding: 4px 10px;
            border-radius: 999px;
            background: rgba(67, 230, 92, 0.14);
            color: #43e65c;
            font-size: 12px;
            font-weight: 700;
            margin-bottom: 12px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(67, 230, 92, 0.22);
            border-radius: 10px;
            overflow: hidden;
          }
          th, td {
            padding: 13px 16px;
            text-align: left;
            font-size: 14px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.07);
          }
          th {
            color: #43e65c;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            background: rgba(67, 230, 92, 0.06);
          }
          a {
            color: #ffffff;
            text-decoration: none;
            font-weight: 600;
          }
          a:hover {
            color: #43e65c;
            text-decoration: underline;
          }
        </style>
      </head>
      <body>
        <div class="wrap">
          <div class="badge">VocodeAI Sitemap</div>
          <h1>VocodeAI XML Sitemap</h1>
          <p>
            This XML sitemap is used by search engines (Google, Bing) to discover canonical URLs on
            <strong>vocodeai.com</strong>. Total URLs: <xsl:value-of select="count(sitemap:urlset/sitemap:url)" />.
          </p>
          <table>
            <thead>
              <tr>
                <th>URL</th>
                <th>Last Modified</th>
                <th>Change Freq</th>
                <th>Priority</th>
              </tr>
            </thead>
            <tbody>
              <xsl:for-each select="sitemap:urlset/sitemap:url">
                <tr>
                  <td>
                    <a href="{sitemap:loc}">
                      <xsl:value-of select="sitemap:loc" />
                    </a>
                  </td>
                  <td><xsl:value-of select="sitemap:lastmod" /></td>
                  <td><xsl:value-of select="sitemap:changefreq" /></td>
                  <td><xsl:value-of select="sitemap:priority" /></td>
                </tr>
              </xsl:for-each>
            </tbody>
          </table>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
