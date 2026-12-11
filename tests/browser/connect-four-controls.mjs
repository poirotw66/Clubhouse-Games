export async function setupTwoPlayers(page, isMobile) {
  if (isMobile) {
    await page.getByRole('button', { name: '對局設定' }).tap();
    const settings = page.getByRole('dialog');
    await settings.getByLabel('對戰方式').selectOption({ label: '雙人對戰' });
    await settings.getByText('套用並開新局').tap();
  } else {
    for (const name of ['雙人對戰', '經典', '7×6']) {
      await page.getByRole('button', { name, exact: true }).click();
    }
  }
}
