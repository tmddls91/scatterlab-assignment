export default defineBackground(() => {
  // 확장 아이콘을 누르면 사이드패널이 열리게 한다. 
  browser.runtime.onInstalled.addListener(() => {
    void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  });
});
