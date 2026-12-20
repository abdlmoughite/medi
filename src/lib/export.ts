import type {Report} from '../types'
import {normalize} from '../utils/format'
const name=(title:string)=>normalize(title).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'medi'
export async function exportPDF(report:Report,mark=true){
  const {jsPDF}=await import('jspdf')
  const pdf=new jsPDF({orientation:report.headers.length>5?'landscape':'portrait'})
  const width=pdf.internal.pageSize.getWidth()-28, bottom=pdf.internal.pageSize.getHeight()-16
  const cols=Math.max(1,report.headers.length), cell=width/cols
  const clean=(value:string|number)=>String(value).replace(/[’‘]/g,"'").replace(/[\u202f\u00a0]/g,' ')
  let y=19
  function header(){
    pdf.setTextColor(37,99,235);pdf.setFontSize(18);pdf.text('MEDI',14,17)
    pdf.setFontSize(13);pdf.setTextColor(15,23,42)
    const title:string[]=pdf.splitTextToSize(clean(report.title),width)
    pdf.text(title,14,28);y=30+title.length*6
    if(mark){pdf.setTextColor(112,82,169);pdf.setFontSize(9);pdf.text('DOCUMENT DE DÉMONSTRATION',14,y);y+=8}
  }
  function line(values:(string|number)[],heading=false){
    pdf.setFont('helvetica',heading?'bold':'normal');pdf.setFontSize(9);pdf.setTextColor(36,50,72)
    const texts=values.map(value=>pdf.splitTextToSize(clean(value),cell-4) as string[])
    const count=Math.max(1,...texts.map(lines=>lines.length))
    let index=0
    while(index<count){
      if(y+8>bottom){pdf.addPage();header();pdf.setFont('helvetica',heading?'bold':'normal');pdf.setFontSize(9);pdf.setTextColor(36,50,72)}
      const chunk=Math.min(count-index,Math.max(1,Math.floor((bottom-y-2)/4.5)))
      texts.forEach((lines,i)=>{const part=lines.slice(index,index+chunk);if(part.length)pdf.text(part,14+i*cell,y)})
      index+=chunk;y+=chunk*4.5+2
    }
    pdf.setDrawColor(225,231,240);pdf.line(14,y-1,14+width,y-1);y+=2
  }
  header();line(report.headers,true);report.rows.forEach(row=>line(row))
  pdf.save(name(report.title)+'.pdf')
}
export async function exportExcel(report:Report){
  const xlsx=await import('xlsx')
  const book=xlsx.utils.book_new()
  const sheet=xlsx.utils.aoa_to_sheet([report.headers,...report.rows])
  sheet['!cols']=report.headers.map((label,i)=>({wch:Math.min(45,Math.max(label.length+4,...report.rows.map(row=>String(row[i]??'').length+2)))}))
  xlsx.utils.book_append_sheet(book,sheet,'MEDI')
  xlsx.writeFile(book,name(report.title)+'.xlsx')
}
export async function readCSV(file:File){
  const xlsx=await import('xlsx')
  const book=xlsx.read(await file.text(),{type:'string',raw:true})
  return xlsx.utils.sheet_to_json<Record<string,string>>(book.Sheets[book.SheetNames[0]],{defval:''})
}
