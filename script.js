// --- 1. تعريف المتغيرات والعناصر الأساسية ---
const workspace = document.getElementById("workspace");
const svgCanvas = document.getElementById("svg-canvas");
const propertiesPanel = document.getElementById("properties-panel");
const textEditor = document.getElementById("node-text-edit");
const colorPicker = document.getElementById("color-picker");
const sizeSlider = document.getElementById("size-slider");

// أدوات الإضافة والربط والحذف والأزرار
const toolBtns = document.querySelectorAll(".tool");
const clearCanvasBtn = document.querySelector(".clear-canvas");
const saveImgBtn = document.querySelector(".save-img");
const saveProjectBtn = document.querySelector(".save-project");
const loadProjectBtn = document.querySelector(".load-project-btn");
const loadProjectInput = document.getElementById("load-project-input");
const deleteElementBtn = document.getElementById("delete-element-btn");

// --- 2. إنشاء بيئة العمل اللانهائية (Viewport Layer) ---
// لحل مشكلة التقريب والتحريك دون إفساد إحداثيات العناصر، ننشئ طبقة شفافة داخل مساحة العمل
const viewport = document.createElement("div");
viewport.id = "viewport";
viewport.style.position = "absolute";
viewport.style.width = "100%";
viewport.style.height = "100%";
viewport.style.transformOrigin = "0 0"; // نقطة الارتكاز للتقريب
workspace.appendChild(viewport);
viewport.appendChild(svgCanvas); // نقل طبقة الرسوميات إلى داخل البيئة اللانهائية
svgCanvas.style.overflow = "visible"; // لضمان عدم قطع الخطوط عند التحريك

// --- حالة التطبيق (State Management) ---
let nodes = []; 
let connections = []; 
let selectedNode = null; 
let currentTool = "add-rect"; 

// متغيرات التحريك والتقريب (Pan & Zoom)
let scale = 1;
let panX = 0;
let panY = 0;
let isPanning = false;
let startPanX = 0;
let startPanY = 0;
let highestZIndex = 100; // للتحكم بجلب العناصر للمقدمة

// متغيرات الربط
let isConnectingMode = false;
let firstNodeToConnect = null;

// متغيرات التراجع والتقدم (Undo / Redo)
let history = [];
let historyIndex = -1;


// --- 3. إدارة الأدوات (Tools Management) ---
toolBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelector(".tools-board .active")?.classList.remove("active");
        btn.classList.add("active");
        currentTool = btn.id;
        
        isConnectingMode = (currentTool === "connector");
        firstNodeToConnect = null; 
        
        workspace.style.cursor = isConnectingMode ? "crosshair" : "default";
        deselectNode();
    });
});


// --- 4. إنشاء العقد (Nodes Creation) ---
workspace.addEventListener("dblclick", (e) => {
    if (isConnectingMode || e.target.closest('.mind-node')) return;
    
    // حساب الإحداثيات الدقيقة بناءً على نسبة التقريب والتحريك الحالية
    const rect = workspace.getBoundingClientRect();
    const x = (e.clientX - rect.left - panX) / scale;
    const y = (e.clientY - rect.top - panY) / scale;

    createNode(x, y);
    saveState(); // حفظ الخطوة للتراجع
});

function createNode(x, y, data = null) {
    const nodeId = data ? data.id : `node_${Date.now()}`;
    const nodeEl = document.createElement("div");
    
    let shapeClass = data ? data.className.replace('mind-node ', '').replace(' selected', '') : "shape-rect";
    if (!data) {
        if (currentTool === "add-circle") shapeClass = "shape-circle";
        if (currentTool === "add-pill") shapeClass = "shape-pill";
    }

    nodeEl.className = `mind-node ${shapeClass}`;
    nodeEl.id = nodeId;
    nodeEl.textContent = data ? data.text : "فكرة جديدة";
    
    nodeEl.style.left = data ? data.left : `${x - 60}px`; 
    nodeEl.style.top = data ? data.top : `${y - 30}px`;
    nodeEl.style.backgroundColor = data ? data.bgColor : colorPicker.value;
    nodeEl.style.fontSize = data ? data.fontSize : `${sizeSlider.value}px`;
    nodeEl.style.zIndex = data && data.zIndex ? data.zIndex : ++highestZIndex;
    nodeEl.style.touchAction = "none"; // حماية الموبايل

    viewport.appendChild(nodeEl);
    nodes.push({ id: nodeId, element: nodeEl });

    makeNodeDraggableAndInteractive(nodeEl);
    
    if (!data) selectNode(nodeEl);
    return nodeEl;
}


// --- 5. نظام السحب والإفلات وجلب للمقدمة (Pointer Events) ---
function makeNodeDraggableAndInteractive(node) {
    let isDragging = false;
    let startX, startY, initialLeft, initialTop;

    node.addEventListener("pointerdown", (e) => {
        // [جلب للمقدمة]: عند النقر، تصبح العقدة فوق الجميع
        node.style.zIndex = ++highestZIndex;

        if (isConnectingMode) {
            handleConnectionClick(node);
            return; 
        }

        isDragging = true;
        selectNode(node);
        
        startX = e.clientX;
        startY = e.clientY;
        initialLeft = node.offsetLeft;
        initialTop = node.offsetTop;

        node.setPointerCapture(e.pointerId);
    });

    node.addEventListener("pointermove", (e) => {
        if (!isDragging) return;

        // قسمة مسافة السحب على مقياس التقريب (Scale) لضمان حركة دقيقة أثناء الـ Zoom
        const dx = (e.clientX - startX) / scale;
        const dy = (e.clientY - startY) / scale;

        node.style.left = `${initialLeft + dx}px`;
        node.style.top = `${initialTop + dy}px`;

        updateConnections();
    });

    node.addEventListener("pointerup", (e) => {
        if (!isDragging) return;
        isDragging = false;
        node.releasePointerCapture(e.pointerId);
        
        // إذا تحركت العقدة بالفعل، نحفظ الخطوة في التراجع
        if (Math.abs(e.clientX - startX) > 2 || Math.abs(e.clientY - startY) > 2) {
            saveState(); 
        }
    });
}


// --- 6. التحديد والتحرير (Selection & Properties) ---
function selectNode(node) {
    deselectNode(); 
    selectedNode = node;
    selectedNode.classList.add("selected");
    propertiesPanel.style.display = "flex";
    textEditor.value = selectedNode.textContent;
}

function deselectNode() {
    if (selectedNode) {
        selectedNode.classList.remove("selected");
        selectedNode = null;
    }
    propertiesPanel.style.display = "none";
}

workspace.addEventListener("pointerdown", (e) => {
    if (e.target === workspace || e.target === viewport || e.target === svgCanvas) {
        deselectNode();
        
        // التحقق من بدء تحريك مساحة العمل (Pan) - بالضغط على Alt أو العجلة الوسطى
        if (e.button === 1 || e.altKey) {
            isPanning = true;
            startPanX = e.clientX - panX;
            startPanY = e.clientY - panY;
            workspace.style.cursor = "grabbing";
        }
    }
});

workspace.addEventListener("pointermove", (e) => {
    // منطق تحريك اللوحة اللانهائية (Pan)
    if (isPanning) {
        panX = e.clientX - startPanX;
        panY = e.clientY - startPanY;
        viewport.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    }
});

workspace.addEventListener("pointerup", () => {
    if (isPanning) {
        isPanning = false;
        workspace.style.cursor = isConnectingMode ? "crosshair" : "default";
    }
});

// التقريب والتبعيد (Zoom)
workspace.addEventListener("wheel", (e) => {
    // يمكنك إضافة e.ctrlKey لتقييد التقريب بزر الكنترول، هنا تركناه حراً لسهولة الاستخدام
    e.preventDefault();
    const zoomFactor = 0.05;
    if (e.deltaY < 0) {
        scale += zoomFactor; // تقريب
    } else {
        scale -= zoomFactor; // تبعيد
    }
    // منع التصغير جداً أو التكبير المبالغ فيه
    scale = Math.max(0.3, Math.min(scale, 3)); 
    viewport.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
});

// تحديث النصوص والألوان
textEditor.addEventListener("change", (e) => {
    if (selectedNode) {
        selectedNode.textContent = e.target.value;
        updateConnections(); 
        saveState();
    }
});

colorPicker.addEventListener("change", (e) => {
    if (selectedNode) {
        selectedNode.style.backgroundColor = e.target.value;
        saveState();
    }
});

sizeSlider.addEventListener("change", (e) => {
    if (selectedNode) {
        selectedNode.style.fontSize = `${e.target.value}px`;
        updateConnections();
        saveState();
    }
});


// --- 7. نظام الربط والخطوط (Connectors System) ---
function handleConnectionClick(node) {
    if (!firstNodeToConnect) {
        firstNodeToConnect = node;
        node.style.border = "2px dashed red"; 
    } else {
        if (firstNodeToConnect !== node) {
            createConnection(firstNodeToConnect, node);
            saveState(); // حفظ حالة الربط
        }
        firstNodeToConnect.style.border = "";
        firstNodeToConnect = null;
    }
}

function createConnection(node1, node2) {
    const exists = connections.some(c => 
        (c.node1 === node1 && c.node2 === node2) || 
        (c.node1 === node2 && c.node2 === node1)
    );
    if (exists) return;

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("marker-end", "url(#arrowhead)");
    svgCanvas.appendChild(line);

    connections.push({ node1, node2, line });
    updateConnections(); 
}

function updateConnections() {
    // الميزة المعمارية: لأن جميع العناصر داخل الـ Viewport، الإحداثيات هنا بسيطة ومستقلة عن التقريب!
    connections.forEach(conn => {
        const x1 = conn.node1.offsetLeft + (conn.node1.offsetWidth / 2);
        const y1 = conn.node1.offsetTop + (conn.node1.offsetHeight / 2);
        const x2 = conn.node2.offsetLeft + (conn.node2.offsetWidth / 2);
        const y2 = conn.node2.offsetTop + (conn.node2.offsetHeight / 2);

        conn.line.setAttribute("x1", x1);
        conn.line.setAttribute("y1", y1);
        conn.line.setAttribute("x2", x2);
        conn.line.setAttribute("y2", y2);
    });
}


// --- 8. نظام الحذف (Deletion System) ---
function deleteSelectedElement() {
    if (!selectedNode) return;

    connections = connections.filter(conn => {
        if (conn.node1 === selectedNode || conn.node2 === selectedNode) {
            conn.line.remove(); 
            return false; 
        }
        return true;
    });

    selectedNode.remove();
    nodes = nodes.filter(n => n.element !== selectedNode);

    deselectNode();
    saveState(); // حفظ حالة الحذف
}

deleteElementBtn.addEventListener("click", deleteSelectedElement);


// --- 9. نظام التراجع والتقدم (Undo / Redo) ---
function saveState() {
    const projectData = getProjectData();
    // إزالة أي مسار مستقبلي إذا قمنا بالتراجع ثم قمنا بخطوة جديدة
    history = history.slice(0, historyIndex + 1);
    history.push(JSON.stringify(projectData));
    historyIndex++;
}

function undo() {
    if (historyIndex > 0) {
        historyIndex--;
        restoreProjectData(JSON.parse(history[historyIndex]));
    }
}

function redo() {
    if (historyIndex < history.length - 1) {
        historyIndex++;
        restoreProjectData(JSON.parse(history[historyIndex]));
    }
}

document.addEventListener("keydown", (e) => {
    const activeTag = document.activeElement.tagName.toLowerCase();
    const isTyping = (activeTag === "input" || activeTag === "textarea");

    if (!isTyping && (e.key === "Delete" || e.key === "Backspace")) {
        deleteSelectedElement();
    }
    
    // اختصارات التراجع والتقدم (Ctrl+Z و Ctrl+Y)
    if (e.ctrlKey && e.key.toLowerCase() === 'z') {
        undo();
    } else if (e.ctrlKey && e.key.toLowerCase() === 'y') {
        redo();
    }
});


// --- 10. التصدير والاستيراد والمخرجات (Export/Import) ---
function getProjectData() {
    return {
        nodes: nodes.map(n => ({
            id: n.id,
            text: n.element.textContent,
            left: n.element.style.left,
            top: n.element.style.top,
            bgColor: n.element.style.backgroundColor,
            fontSize: n.element.style.fontSize,
            className: n.element.className,
            zIndex: n.element.style.zIndex
        })),
        connections: connections.map(c => ({
            node1Id: c.node1.id,
            node2Id: c.node2.id
        }))
    };
}

function restoreProjectData(data) {
    // مسح الشاشة الحالية
    nodes.forEach(n => n.element.remove());
    connections.forEach(c => c.line.remove());
    nodes = [];
    connections = [];
    deselectNode();

    // استعادة العقد
    data.nodes.forEach(nData => createNode(0, 0, nData));

    // استعادة الروابط
    data.connections.forEach(cData => {
        const node1 = nodes.find(n => n.id === cData.node1Id)?.element;
        const node2 = nodes.find(n => n.id === cData.node2Id)?.element;
        if (node1 && node2) createConnection(node1, node2);
    });
}

// مسح اللوحة
clearCanvasBtn.addEventListener("click", () => {
    restoreProjectData({ nodes: [], connections: [] });
    saveState();
});

// حفظ כصورة
saveImgBtn.addEventListener("click", () => {
    deselectNode(); 
    // إعادة التحريك والتقريب للوضع الافتراضي مؤقتاً لضمان التقاط الشاشة كاملة
    const oldTransform = viewport.style.transform;
    viewport.style.transform = `translate(0px, 0px) scale(1)`;
    
    setTimeout(() => {
        html2canvas(workspace).then(canvas => {
            const link = document.createElement("a");
            link.download = `mindmap_${Date.now()}.png`;
            link.href = canvas.toDataURL("image/png");
            link.click();
            
            // استعادة التقريب والتحريك بعد الحفظ
            viewport.style.transform = oldTransform;
        });
    }, 100);
});

// حفظ المشروع (.json)
saveProjectBtn.addEventListener("click", () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(getProjectData()));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `project_${Date.now()}.json`);
    document.body.appendChild(downloadAnchorNode); 
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
});

// فتح مشروع (Load .json)
loadProjectBtn.addEventListener("click", () => loadProjectInput.click());

loadProjectInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const data = JSON.parse(event.target.result);
            restoreProjectData(data);
            
            // إعادة ضبط مساحة العمل
            scale = 1; panX = 0; panY = 0;
            viewport.style.transform = `translate(0px, 0px) scale(1)`;
            
            saveState(); // حفظ حالة الفتح في التاريخ
        } catch (error) {
            alert("خطأ: الملف المختار غير صالح أو تالف.");
        }
    };
    reader.readAsText(file);
    // تصفير الحقل ليسمح باختيار نفس الملف مرة أخرى إذا لزم الأمر
    e.target.value = ''; 
});

// إغلاق الرسالة الإرشادية
const guideBanner = document.getElementById("guide-banner");
const closeBannerBtn = document.getElementById("close-banner");

if (closeBannerBtn && guideBanner) {
    closeBannerBtn.addEventListener("click", () => {
        guideBanner.style.display = "none";
        workspace.style.marginTop = "0"; 
        setTimeout(updateConnections, 300); 
    });
}

// أخذ لقطة للحالة الصفرية (شاشة فارغة) كأول خطوة في نظام التراجع
saveState();