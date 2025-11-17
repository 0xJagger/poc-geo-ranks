import { Graph, IdUtils } from '@graphprotocol/grc-20'
import type { Id } from '@graphprotocol/grc-20'
import { EditProposal } from '@graphprotocol/grc-20/proto'

/**
 * Script to measure the size of encoded GRC-20 rank lists with different numbers of ranked items
 */

// Helper function to create a realistic rank list edit with N ranked items
// Assumes items already exist - only creates RankList entity and relations
function createRankListEdit(numItems: number, includeProperties: boolean = false): { 
  name: string
  ops: any[]
  summary: { 
    properties: number
    rankListEntity: number
    relations: number
  } 
} {
  const allOps: any[] = []
  let propertyCount = 0
  
  // Step 1: Create standard properties (if needed - first time setup)
  let nameProperty: any
  let rankTypeProperty: any
  let ranksProperty: any
  let scoreProperty: any
  
  if (includeProperties) {
    nameProperty = Graph.createProperty({
      name: 'name',
      dataType: 'STRING',
    })
    allOps.push(...nameProperty.ops)
    
    rankTypeProperty = Graph.createProperty({
      name: 'rank_type',
      dataType: 'STRING',
    })
    allOps.push(...rankTypeProperty.ops)
    
    ranksProperty = Graph.createProperty({
      name: 'ranks',
      dataType: 'RELATION',
    })
    allOps.push(...ranksProperty.ops)
    
    scoreProperty = Graph.createProperty({
      name: 'score',
      dataType: 'NUMBER',
    })
    allOps.push(...scoreProperty.ops)
    
    propertyCount = 4
  } else {
    // Reuse existing property IDs (in real scenario, these would be looked up)
    nameProperty = Graph.createProperty({ name: 'name', dataType: 'STRING' })
    rankTypeProperty = Graph.createProperty({ name: 'rank_type', dataType: 'STRING' })
    ranksProperty = Graph.createProperty({ name: 'ranks', dataType: 'RELATION' })
    scoreProperty = Graph.createProperty({ name: 'score', dataType: 'NUMBER' })
  }
  
  // Step 2: Create RankList entity
  const rankListEntity = Graph.createEntity({
    values: [
      { property: nameProperty.id, value: 'My Rank List' },
      { property: rankTypeProperty.id, value: 'weighted_rank' },
    ],
  })
  allOps.push(...rankListEntity.ops)
  
  // Step 3: Assume item entities already exist - just use their IDs
  // In real scenario, these would be existing entity IDs
  const itemEntities: Id[] = []
  for (let i = 0; i < numItems; i++) {
    // Generate IDs to simulate existing items
    itemEntities.push(IdUtils.generate())
  }
  
  // Step 4: Create relations from RankList to existing items (with score)
  for (let i = 0; i < numItems; i++) {
    // Assign scores in a tiered fashion (S=6, A=5, B=4, C=3, D=2, F=1)
    const score = 6 - Math.floor((i / numItems) * 6)
    const clampedScore = Math.max(1, Math.min(6, score))
    
    const relation = Graph.createRelation({
      fromEntity: rankListEntity.id,
      toEntity: itemEntities[i],
      type: ranksProperty.id,
      entityValues: [
        { property: scoreProperty.id, value: String(clampedScore) },
      ],
    })
    allOps.push(...relation.ops)
  }
  
  return {
    name: `Rank List with ${numItems} items`,
    ops: allOps,
    summary: {
      properties: propertyCount,
      rankListEntity: 1, // Just the RankList entity
      relations: numItems,
    },
  }
}

// Helper function to encode edit and get size
function encodeAndMeasure(edit: { name: string; ops: any[] }, authorAddress: string): {
  numOps: number
  encodedSizeBytes: number
  encodedSizeKB: number
} {
  const editBytes = EditProposal.encode({
    name: edit.name,
    ops: edit.ops,
    author: authorAddress,
  })
  
  return {
    numOps: edit.ops.length,
    encodedSizeBytes: editBytes.length,
    encodedSizeKB: editBytes.length / 1024,
  }
}

// Main function to measure rank list sizes
function measureRankListSizes() {
  console.log('📊 Measuring GRC-20 Rank List Sizes (Items Already Exist)\n')
  console.log('=' .repeat(80))
  console.log('\n⚠️  Assumption: Item entities already exist in the graph')
  console.log('   Only measuring: RankList entity + Relations with scores\n')
  
  // Define different rank list sizes (number of ranked items)
  const rankListSizes = [1, 5, 10, 25, 50, 75, 100, 150, 200, 300]
  
  // Use a dummy author address for encoding
  const authorAddress = '0x0000000000000000000000000000000000000000'
  
  const results: Array<{
    numItems: number
    numProperties: number
    rankListEntity: number
    numRelations: number
    totalOps: number
    encodedSizeBytes: number
    encodedSizeKB: number
    bytesPerItem: number
    bytesPerOp: number
  }> = []
  
  console.log('\n🔄 Generating rank lists (voting on existing items)...\n')
  
  for (const numItems of rankListSizes) {
    console.log(`Creating rank list with ${numItems} ranked items...`)
    const rankListEdit = createRankListEdit(numItems, false) // Don't include properties
    const measurement = encodeAndMeasure(rankListEdit, authorAddress)
    
    const bytesPerItem = numItems > 0 ? measurement.encodedSizeBytes / numItems : 0
    const bytesPerOp = measurement.encodedSizeBytes / measurement.numOps
    
    results.push({
      numItems,
      numProperties: rankListEdit.summary.properties,
      rankListEntity: rankListEdit.summary.rankListEntity,
      numRelations: rankListEdit.summary.relations,
      totalOps: measurement.numOps,
      encodedSizeBytes: measurement.encodedSizeBytes,
      encodedSizeKB: measurement.encodedSizeKB,
      bytesPerItem,
      bytesPerOp,
    })
    
    console.log(`  ✓ Total operations: ${measurement.numOps} (1 entity + ${numItems} relations)`)
    console.log(`  ✓ Encoded size: ${measurement.encodedSizeBytes} bytes (${measurement.encodedSizeKB.toFixed(2)} KB)`)
    console.log(`  ✓ Bytes per ranked item: ${bytesPerItem.toFixed(2)}`)
    console.log(`  ✓ Bytes per op: ${bytesPerOp.toFixed(2)}\n`)
  }
  
  // Display detailed summary table
  console.log('=' .repeat(80))
  console.log('\n📋 RANK LIST SIZE SUMMARY\n')
  console.log('┌─────────┬───────────┬───────────┬──────────────┬───────────┐')
  console.log('│ # Items │ # Rels    │ # Ops     │ Size (bytes) │ Size (KB) │')
  console.log('├─────────┼───────────┼───────────┼──────────────┼───────────┤')
  
  for (const result of results) {
    const itemsStr = result.numItems.toString().padEnd(7)
    const relsStr = result.numRelations.toString().padEnd(9)
    const opsStr = result.totalOps.toString().padEnd(9)
    const bytesStr = result.encodedSizeBytes.toString().padEnd(12)
    const kbStr = result.encodedSizeKB.toFixed(2).padEnd(9)
    
    console.log(`│ ${itemsStr} │ ${relsStr} │ ${opsStr} │ ${bytesStr} │ ${kbStr} │`)
  }
  
  console.log('└─────────┴───────────┴───────────┴──────────────┴───────────┘')
  
  // Display cost analysis table
  console.log('\n📈 COST ANALYSIS\n')
  console.log('┌─────────┬─────────────────┬────────────────┐')
  console.log('│ # Items │ Bytes/Item      │ Bytes/Op       │')
  console.log('├─────────┼─────────────────┼────────────────┤')
  
  for (const result of results) {
    const itemsStr = result.numItems.toString().padEnd(7)
    const bytesPerItemStr = result.bytesPerItem.toFixed(2).padEnd(15)
    const bytesPerOpStr = result.bytesPerOp.toFixed(2).padEnd(14)
    
    console.log(`│ ${itemsStr} │ ${bytesPerItemStr} │ ${bytesPerOpStr} │`)
  }
  
  console.log('└─────────┴─────────────────┴────────────────┘')
  
  // Calculate statistics
  const avgBytesPerItem = results.filter(r => r.numItems > 0).reduce((sum, r) => sum + r.bytesPerItem, 0) / results.filter(r => r.numItems > 0).length
  const avgBytesPerOp = results.reduce((sum, r) => sum + r.bytesPerOp, 0) / results.length
  
  console.log('\n📊 STATISTICS\n')
  console.log(`Average bytes per ranked item: ${avgBytesPerItem.toFixed(2)}`)
  console.log(`Average bytes per operation:   ${avgBytesPerOp.toFixed(2)}`)
  
  // Projections for common scenarios
  console.log('\n🎯 PROJECTIONS FOR COMMON SCENARIOS\n')
  
  const scenarios = [
    { name: 'Small rank list (10 items)', items: 10 },
    { name: 'Medium rank list (30 items)', items: 30 },
    { name: 'Large rank list (50 items)', items: 50 },
    { name: 'Very large rank list (100 items)', items: 100 },
    { name: 'Massive rank list (500 items)', items: 500 },
  ]
  
  for (const scenario of scenarios) {
    // Find closest measurement or interpolate
    const closestResult = results.reduce((prev, curr) => 
      Math.abs(curr.numItems - scenario.items) < Math.abs(prev.numItems - scenario.items) ? curr : prev
    )
    
    const estimatedBytes = Math.round(closestResult.bytesPerItem * scenario.items)
    const estimatedKB = (estimatedBytes / 1024).toFixed(2)
    const estimatedOps = Math.round((closestResult.totalOps / closestResult.numItems) * scenario.items)
    
    console.log(`• ${scenario.name}:`)
    console.log(`  - Estimated operations: ~${estimatedOps}`)
    console.log(`  - Estimated size: ~${estimatedBytes} bytes (~${estimatedKB} KB)`)
  }
  
  console.log('\n' + '='.repeat(80))
  console.log('✅ Measurement complete!')
}

// Run the measurements
console.log('\n' + '='.repeat(80))
console.log('🚀 GRC-20 Rank List Size Analysis Tool')
console.log('='.repeat(80) + '\n')

measureRankListSizes()
