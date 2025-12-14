import React, { forwardRef, useRef } from "react";
import { getProfile } from "../../store/profile.store";
import logo from "../../assets/petronas_black2.png";

const DeliveryNotePrint = forwardRef((props, ref) => {
  const profile = getProfile();
  const iframeRef = useRef(null);

  // Number to Khmer words conversion function remains the same
  const numberToKhmerWords = (number, unit = '') => {
    const units = ["", "មួយ", "ពីរ", "បី", "បួន", "ប្រាំ", "ប្រាំមួយ", "ប្រាំពីរ", "ប្រាំបី", "ប្រាំបួន"];
    const tens = ["", "ដប់", "ម្ភៃ", "សាមសិប", "សែសិប", "ហាសិប", "ហុកសិប", "ចិតសិប", "ប៉ែតសិប", "កៅសិប"];
    const scales = ["", "ពាន់", "ម៉ឺន", "លាន", "ដប់លាន", "រយលាន", "ពាន់លាន"];

    // Handle unit
    const getUnitInKhmer = (unit) => {
      const cleanUnit = unit?.trim().toUpperCase() || '';
      switch (cleanUnit) {
        case 'L': return 'លីត្រ';
        case 'T': return 'តោន';
        case 'KG': return 'គីឡូក្រាម';
        case 'G': return 'ក្រាម';
        case 'M': return 'ម៉ែត្រ';
        case 'CM': return 'សង់ទីម៉ែត្រ';
        case 'MM': return 'មីលីម៉ែត្រ';
        default: return unit;
      }
    };

    if (number === null || number === undefined || isNaN(number)) return '';
    if (number === 0) return 'សូន្យ' + getUnitInKhmer(unit);

    const wholePart = Math.floor(number);
    const decimalPart = Math.round((number - wholePart) * 100);

    const convertLessThanOneMillion = (num) => {
      if (num === 0) return "";
      let str = "";

      if (num >= 100000) {
        const hundredThousands = Math.floor(num / 100000);
        str += units[hundredThousands] + "រយ";
        num %= 100000;
      }

      if (num >= 10000) {
        const tenThousands = Math.floor(num / 10000);
        str += tens[tenThousands];
        num %= 10000;
      }

      if (num >= 1000) {
        const thousands = Math.floor(num / 1000);
        str += units[thousands] + "ពាន់";
        num %= 1000;
      }

      if (num >= 100) {
        const hundreds = Math.floor(num / 100);
        str += units[hundreds] + "រយ";
        num %= 100;
      }

      if (num >= 10) {
        const ten = Math.floor(num / 10);
        str += tens[ten];
        num %= 10;
      }

      if (num > 0) {
        str += units[num];
      }

      return str;
    };

    let wholeWords = "";
    let remaining = wholePart;

    if (remaining === 0) {
      wholeWords = "សូន្យ";
    } else {
      const millions = Math.floor(remaining / 1000000);
      remaining %= 1000000;

      if (millions > 0) {
        wholeWords += convertLessThanOneMillion(millions) + "លាន";
      }

      wholeWords += convertLessThanOneMillion(remaining);
    }

    let decimalWords = "";
    if (decimalPart > 0) {
      decimalWords = " ចុច ";
      if (decimalPart < 10) {
        decimalWords += units[0] + units[decimalPart];
      } else {
        const ten = Math.floor(decimalPart / 10);
        const unit = decimalPart % 10;
        decimalWords += tens[ten] + (unit !== 0 ? units[unit] : "");
      }
    }

    // Final result with unit
    const unitText = getUnitInKhmer(unit);
    return (wholeWords + decimalWords).trim() + (unitText ? unitText : '');
  };

  const getUnitInKhmer = (unit = '') => {
    const cleanUnit = unit?.trim().toUpperCase() || '';
    switch (cleanUnit) {
      case 'L': return 'លីត្រ';
      case 'T': return 'តោន';
      case 'KG': return 'គីឡូក្រាម';
      case 'G': return 'ក្រាម';
      case 'M': return 'ម៉ែត្រ';
      case 'CM': return 'សង់ទីម៉ែត្រ';
      case 'MM': return 'មីលីម៉ែត្រ';
      default: return unit;
    }
  };

  const formatPhoneNumber = (phone) => {
    if (!phone) return "";
    return phone
      .split("/")
      .map((num) => {
        const digits = num.replace(/\D/g, "");
        if (digits.length === 10) {
          return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
        }
        return num.trim();
      })
      .join(" / ");
  };

  const printContent = (printData) => {
    const { data, items } = printData || {};
    if (!iframeRef.current) return;

    const doc = iframeRef.current.contentDocument || iframeRef.current.contentWindow.document;

    const processedItems = (items || []).map(item => {
      let quantity = item.quantity || 0;
      let unit = item.unit || '';
      if (typeof quantity === 'string') {
        const match = quantity.match(/^(\d+(?:\.\d+)?)([A-Za-z]*)$/);
        if (match) {
          quantity = parseFloat(match[1]);
          if (match[2]) unit = match[2];
        } else {
          quantity = parseFloat(quantity) || 0;
        }
      }
      return {
        ...item,
        quantity,
        khmer_word: numberToKhmerWords(quantity, unit)
      };
    });

    // Calculate total quantity
    const totalQuantity = processedItems.reduce((sum, item) => sum + item.quantity, 0);
    const totalKhmerWord = numberToKhmerWords(totalQuantity, processedItems[0]?.unit || '');

    // Create table rows with blank rows if needed
    let tableRows = '';
    
    // Add actual items
    processedItems.forEach((item, idx) => {
      tableRows += `
        <tr>
          <td>${idx + 1}</td>
          <td class="wrap-text"><span class="metal">${item?.category_name || ''}</span></td>
          <td>${item?.unit || ''}</td>
          <td>${parseFloat(item?.quantity || 0).toLocaleString('en-US')}</td>
          <td class="wrap-text">${item?.khmer_word || ''}</td>
          <td class="wrap-text">${item?.note || ''}</td>
        </tr>
      `;
    });
    
    // Add blank rows if we have less than 3 items
    const blankRowsNeeded = Math.max(0, 3 - processedItems.length);
    for (let i = 0; i < blankRowsNeeded; i++) {
      tableRows += `
        <tr>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
        </tr>
      `;
    }

    const html = `
        <!DOCTYPE html>
        <html lang="km">
        <head>
          <meta charset="UTF-8">
          <title>Delivery Note - ${data?.delivery_number || ''}</title>
          <link href="https://fonts.googleapis.com/css2?family=Battambang:wght@100;300;400;700;900&family=Fasthand&family=Freehand&family=Khmer&family=Metal&family=Moul&family=Siemreap&display=swap" rel="stylesheet">
          <style>
            @page { size: A4; margin: 0; }
            html, body {
              width: 210mm;
              height: 297mm;
              margin: 0;
              padding: 0;
              font-family: 'Siemreap', 'Khmer OS System', Arial, sans-serif;
              font-size: 11pt;
            }
            .metal { font-family: 'Metal', 'Khmer OS', 'Khmer OS System', sans-serif; font-weight: 500; }
            .metal_address {
              font-family: 'Metal', 'Khmer OS', 'Khmer OS System', sans-serif;
              font-size: 10pt;
              font-weight: 500;
            }
            .siemreap-bold {
              font-family: 'Siemreap', sans-serif;
              font-weight: bold;
              color: #454545;
            }
            .delivery-note-print {
              width: 190mm;
              height: 277mm;
              padding: 10mm;
              margin: auto;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            /* Improved Header Styling */
            .header-container {
              display: flex;
              align-items: flex-start;
              justify-content: space-between;
              margin-bottom: 10mm;
            }

            .logo-section {
              width: 25%;
              text-align: left;
            }

            .logo-image {
              width: 100px;
              height: auto;
              object-fit: contain;
            }

            .header-section {
              width: 75%;
              text-align: center;
            }

            .header-title {
              font-family: 'Moul', 'Khmer OS Muol Light', sans-serif;
              font-size: 14pt;
              font-weight: 900;
              margin: 0 0 2mm 0;
              line-height: 1.3;
            }

            .header-number {
              font-family: 'Siemreap', 'Khmer OS', sans-serif;
              font-size: 12pt;
              margin: 0;
            }
            
            .info-container { 
              display: flex; 
              justify-content: space-between; 
              margin-bottom: 5mm; 
            }
            .info-left, .info-right { 
              width: 48%; 
            }
            .info-left p, .info-right p { 
              margin: 2mm 0; 
            }
            
            /* Fixed Grid Layout for Customer Info */
            .customer-info-grid {
              display: grid;
              grid-template-columns: auto auto 1fr;
              width: 100%;
            }
            .customer-info-grid p {
              margin: 3px 0;
            }
            .customer-info-grid .label {
              text-align: left;
              margin-right: 5px;
            }
            .customer-info-grid .separator {
              margin: 0 5px;
            }
            .customer-info-grid .value {
              text-align: left;
              word-break: break-word;
              max-width: 80%;
            }
            
            /* Style for long addresses that need wrapping */
            .wrap-text {
              word-wrap: break-word;
              overflow-wrap: break-word;
              white-space: normal;
              line-height: 1.4;
            }
            
            table { 
              width: 100%; 
              border-collapse: collapse; 
              font-size: 10pt; 
              margin: 0 auto;
            }
            
            th { 
              border: 1px solid black; 
              padding: 1mm;
              text-align: center; 
            }
            
            td { 
              border: 1px solid black; 
              padding: 2mm;
              text-align: center;
              height: 10mm; /* Set minimum height for rows */
            }
             
            .dotted-quantity { 
              letter-spacing: 1px; 
            }
            .note-section { 
              margin-top: 6mm; 
            }
            .signatures {
              display: flex;
              justify-content: space-between;
              margin-top: -31px;
              margin-bottom: 80px;
            }
            .signature-block { width: 25%; text-align: center; margin-top: 60px; }
            .signature-line { 
              border-bottom: 1px solid black; 
              margin-top: 20mm; 
              margin-bottom: 5mm; 
            }
            .moul-regular {
              font-family: "Moul", serif;
              font-weight: 200;
            }
           
            /* New Footer Styles */
            .document-footer {
              width: 100%;
              margin-top: -60px;
              border-top: 1px dotted  #000000;
              padding-top: 4mm;
              display: flex;
              justify-content: space-between;
              font-size: 10pt;
            }
            
            .footer-left {
              display: flex;
              width: 70%;
              margin-top: 120px;
            }
            
            .footer-right {
              width: 30%;
              text-align: right;
              padding-right: 10mm;
            }
            
            .footer-item {
              flex: 1;
              text-align: left;
              padding: 0 2mm;
            }
            
            .footer-label {
              font-family: 'Siemreap', 'Khmer OS System', sans-serif;
              font-weight: bold;
              display: inline-block;
              margin-right: 1mm;
            }
            
            .footer-value {
              font-family: 'Metal', 'Khmer OS', 'Khmer OS System', sans-serif;
              font-weight: normal;
            }
            
            .footer-signature {
              text-align: center;
            }
            
            .footer-signature .signature-line {
              width: 80%;
              margin: 8mm auto 2mm;
              border-bottom: 1px solid black;
               margin-top: 60px;
            }
            
            .footer-signature p {
              margin: 1mm 0;
            }
            
            small {
              font-size: 8pt;
              color: #999;
              margin-top: -4px;
            }
            
            /* Table improvements for text wrapping */
            table td {
              word-break: break-word;
              max-width: 150px; /* Limit width to force wrapping */
            }

            /* Empty row style for blank spaces */
            tr.empty-row td {
              height: 30px;
            }
          </style>
        </head>
        <body>
          <div class="delivery-note-print">
            <div>
              <div class="header-container">
                <div class="logo-section">
                  <img src="${logo}" alt="Company Logo" class="logo-image" />
                </div>
                <div class="header-section">
                  <h2 class="header-title">ប័ណ្ណដឹកជញ្ជូនប្រេងឥន្ធន</h2>
                  <p class="header-number">លេខ៖ ${data?.delivery_number || ''}</p>
                </div>
              </div>

              <div class="info-container">
                <div class="info-left">
                  <p><span class="siemreap-bold">ចេញពីពោងស្តុកលេខ៖ </span><span class="metal">${profile?.branch_name || 'ស្រុកស្រែអំបិល'}</span></p>
                  <p><span class="siemreap-bold">អាសយដ្ឋាន៖</span><span class="metal_address wrap-text"> ${profile?.address || ''