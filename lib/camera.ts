export async function scanCamera(video:HTMLVideoElement,detected:(value:string)=>void){
  const {BrowserQRCodeReader}=await import('@zxing/browser')
  return new BrowserQRCodeReader().decodeFromVideoDevice(undefined,video,(result,error,controls)=>{
    if(result){controls.stop();detected(result.getText())}
  })
}