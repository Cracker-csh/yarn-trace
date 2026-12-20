import { PrismaService } from '../src/prisma/prisma.service';
const prisma = new PrismaService();

async function main() {
  const productionOrders = await prisma.productionOrder.findMany({
    // Fetch all production orders to understand the structure
    include: {
      orderDetails: {
        include: {
          lot: true,
        }
      },
    }
  });
  
  console.log('Total Production Orders:', productionOrders.length);
  
  // Find orders with FINISHED_YARN product type
  const finishedYarnOrders = productionOrders.filter(po => 
    po.productType === 'FINISHED_YARN'
  );
  
  console.log('\n--- Finished Yarn Orders ---');
  finishedYarnOrders.forEach(po => {
    console.log('\nOrder:', po.orderNumber, '-', po.productName);
    console.log('Product Type:', po.productType);
    console.log('Target Quantity:', po.targetQuantity, po.unit);
    
    if (po.orderDetails && po.orderDetails.length > 0) {
      const details = po.orderDetails[0];
      console.log('Order Details:');
      console.log('  - requiredKg:', details.requiredKg);
      console.log('  - orderDate:', details.orderDate);
      
      if (details.lot) {
        console.log('\nAssociated Lot:');
        console.log('  - id:', details.lot.id);
        console.log('  - yarnId:', details.lot.yarnId);
        console.log('  - yarn.type:', details.lot.yarn?.type);
      }
    }
  });
}

main().catch(console.error).finally(() => process.exit(0));
